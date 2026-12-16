import fs from 'node:fs';
import path from 'node:path';
import { 
  defineWorkflow, 
  inputStep, 
  toolStep, 
  agentStep, 
  outputStep, 
  ToolRegistry, 
  OmegaRuntime, 
  AgentWorkflowRunner, 
  ProviderRegistry, 
  chatCompletionsModel, 
  tool, 
  FileSubagentSessionStore, 
  SubagentSupervisor 
} from '@future-agi/omega-core';
import { functionModel } from '@future-agi/omega-core/testing';
import { rankIssues } from './ranker.mjs';
import { loadState, saveState, markIssue, branchForIssue } from './state.mjs';
import { buildFixerProfile, fixIssue } from './fixer.mjs';
import { runTests, evaluateGate, openPullRequest } from './gatekeeper.mjs';
import { writeMorningReport } from './report.mjs';
import { SonarClient } from './sonar.mjs';
import { SEED_ISSUES, writeSeedIssues } from './seed.mjs';
import { createLogger, heartbeat } from './log.mjs';

export function createModel(config) {
  if (config.offline) {
    return functionModel({
      id: 'offline-function',
      respond: (request) => {
        const lastUserMsg = request.messages && request.messages.length > 0
          ? request.messages[request.messages.length - 1].content
          : 'no prompt';
        return {
          content: `Offline analysis of: ${lastUserMsg.substring(0, 100)}. Recommendation: maintain high standards, verify zero regressions.`
        };
      }
    });
  }
  return chatCompletionsModel({
    id: 'nightcrew-model',
    baseUrl: config.model.baseUrl,
    model: config.model.name,
    apiKey: config.model.apiKey,
    // Free-tier Gemini quota is tight: retry 429/5xx with backoff.
    retry: true
  });
}

export async function runCrew(config) {
  fs.mkdirSync(config.runDir, { recursive: true });
  const logger = createLogger(config.runDir);
  const startedAt = new Date().toISOString();

  logger.info('Starting Nightcrew workflow run', { config: { runDir: config.runDir, offline: config.offline, dryRun: config.dryRun } });

  let scanResultCache = null;
  let rankResultCache = null;
  let resultsCache = null;

  const registry = new ToolRegistry();
  registry.register(tool({
    name: 'scan_issues',
    description: 'Scan issues from SonarQube or fallback to seed issues',
    inputSchema: { runId: 'string' },
    execute: async (_arg) => {
      let issues = [];
      let source = 'seed';
      const sonarCfg = config.sonar || {};
      if (!config.offline && sonarCfg.token && sonarCfg.projectKey) {
        try {
          const client = new SonarClient({
            hostUrl: sonarCfg.hostUrl || 'https://sonarcloud.io',
            token: sonarCfg.token,
            organization: sonarCfg.organization,
            projectKey: sonarCfg.projectKey
          });
          const searchRes = await client.searchIssues({ ps: 100 });
          issues = searchRes.issues || [];
          source = 'sonar';
        } catch (err) {
          logger.warn('SonarQube scan failed, falling back to seed issues', { error: err.message });
          issues = SEED_ISSUES;
          source = 'seed-fallback';
        }
      } else {
        writeSeedIssues(config.runDir);
        issues = SEED_ISSUES;
        source = 'seed';
      }
      scanResultCache = { count: issues.length, source, issuesJson: JSON.stringify(issues) };
      logger.info('Scan source and count', { source, count: issues.length });
      return scanResultCache;
    }
  }));

  registry.register(tool({
    name: 'rank_issues',
    description: 'Rank and queue issues up to maxIssues',
    inputSchema: { runId: 'string' },
    execute: async (_arg) => {
      let issues = [];
      if (scanResultCache && scanResultCache.issuesJson) {
        issues = JSON.parse(scanResultCache.issuesJson);
      } else {
        const seedFile = path.join(config.runDir, 'seed.json');
        try {
          issues = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
        } catch (_e) {
          writeSeedIssues(config.runDir);
          issues = SEED_ISSUES;
        }
      }
      const ranked = rankIssues(issues, { maxIssues: config.maxIssues || 10 });
      const queueFile = path.join(config.runDir, 'queue.json');
      fs.writeFileSync(queueFile, JSON.stringify(ranked, null, 2));
      rankResultCache = {
        queued: ranked.queue.length,
        skipped: ranked.skipped.length,
        queueJson: JSON.stringify(ranked.queue)
      };
      logger.info('Ranked counts', { queued: ranked.queue.length, skipped: ranked.skipped.length });
      return rankResultCache;
    }
  }));

  registry.register(tool({
    name: 'fix_queue',
    description: 'Iterate through queued issues, run fixer supervisor, run tests, evaluate gate, open PR or record status',
    inputSchema: { runId: 'string' },
    execute: async (_arg) => {
      let queue = [];
      if (rankResultCache && rankResultCache.queueJson) {
        queue = JSON.parse(rankResultCache.queueJson);
      } else {
        const queueFile = path.join(config.runDir, 'queue.json');
        try {
          const rawQueue = JSON.parse(fs.readFileSync(queueFile, 'utf8'));
          queue = rawQueue.queue || rawQueue;
        } catch (_e) {
          const issues = scanResultCache ? JSON.parse(scanResultCache.issuesJson) : SEED_ISSUES;
          const ranked = rankIssues(issues, { maxIssues: config.maxIssues || 10 });
          queue = ranked.queue;
        }
      }

      let state = loadState(config.runDir);
      const fixerProfile = buildFixerProfile(config);
      const supervisor = new SubagentSupervisor({
        store: new FileSubagentSessionStore(path.join(config.runDir, 'subagents'))
      });

      const results = [];
      let fixedCount = 0;
      let needsHumanCount = 0;

      try {
        for (const item of queue) {
          const issue = item.issue || item;
          const key = issue.key;

          if (state[key]?.isDone || ['fixed', 'pr-opened', 'skipped', 'simulated'].includes(state[key]?.status)) {
            logger.info('Issue already done, not repeating', { key, status: state[key]?.status });
            results.push({ key, issue, status: state[key].status, message: 'Already done', prUrl: state[key].prUrl });
            continue;
          }

          logger.info('Starting fix for issue', { key, rule: issue.rule });
          heartbeat(config.runDir, { currentIssue: key });

          const fixRes = await fixIssue({
            issue,
            config,
            runDir: config.runDir,
            logger,
            supervisor,
            profile: fixerProfile
          });

          if (config.paceMs && config.paceMs > 0) {
            await new Promise(r => setTimeout(r, config.paceMs));
          }

          let finalStatus = 'failed';
          let reasons = [];
          let prUrl = null;

          if (fixRes.status === 'simulated') {
            finalStatus = 'simulated';
            markIssue(state, key, { status: 'simulated', fixRes });
            saveState(config.runDir, state);
            results.push({ key, issue, status: 'simulated', message: 'Simulated successful remediation' });
            fixedCount++;
            continue;
          }

          if (fixRes.status === 'failed') {
            finalStatus = 'needs-human';
            reasons = ['fixer execution failed', fixRes.stdoutTail || 'exit code non-zero'];
            markIssue(state, key, { status: 'needs-human', reasons, fixRes });
            saveState(config.runDir, state);
            results.push({ key, issue, status: 'needs-human', reasons });
            needsHumanCount++;
            logger.info('Issue final status', { key, status: finalStatus, reasons });
            continue;
          }

          const testsRes = await runTests(config);
          let qualityGate = null;
          let issueResolved = null;

          const sonarCfg = config.sonar || {};
          if (!config.offline && sonarCfg.token && sonarCfg.projectKey) {
            try {
              const client = new SonarClient({
                hostUrl: sonarCfg.hostUrl || 'https://sonarcloud.io',
                token: sonarCfg.token,
                organization: sonarCfg.organization,
                projectKey: sonarCfg.projectKey
              });
              const qg = await client.qualityGateStatus();
              if (qg && qg.status) qualityGate = qg;
              const openStatus = await client.issueStillOpen(key).catch(() => null);
              if (openStatus !== null) issueResolved = !openStatus;
            } catch (err) {
              logger.warn('SonarQube status check failed', { error: err.message });
            }
          }

          const qGatePass = qualityGate?.status === 'OK' ? true : (qualityGate === null ? null : false);
          const iResolvedPass = issueResolved === true ? true : (issueResolved === null ? null : false);

          const gate = evaluateGate({
            testsPassed: testsRes.passed,
            qualityGate: qGatePass,
            issueResolved: iResolvedPass,
            dryRun: config.dryRun
          });

          if (gate.openPr) {
            const branch = branchForIssue(key);
            try {
              const prRes = await openPullRequest({ config, issue, branch });
              prUrl = prRes.url;
              finalStatus = 'pr-opened';
              fixedCount++;
              markIssue(state, key, { status: 'pr-opened', branch, prUrl });
            } catch (prErr) {
              finalStatus = 'needs-human';
              reasons = [prErr.message];
              markIssue(state, key, { status: 'needs-human', reasons });
              needsHumanCount++;
            }
          } else {
            finalStatus = 'needs-human';
            reasons = gate.reasons;
            markIssue(state, key, { status: 'needs-human', reasons });
            needsHumanCount++;
          }

          saveState(config.runDir, state);
          results.push({ key, issue, status: finalStatus, reasons, prUrl });
          logger.info('Issue final status', { key, status: finalStatus, reasons });
        }
      } finally {
        try {
          await supervisor.dispose();
        } catch (_e) {}
      }

      resultsCache = {
        resultsJson: JSON.stringify(results),
        fixed: fixedCount,
        needsHuman: needsHumanCount
      };
      return resultsCache;
    }
  }));

  registry.register(tool({
    name: 'write_report',
    description: 'Compile and write morning report markdown',
    inputSchema: { agentNote: 'string' },
    execute: async (arg) => {
      let rankedData = { queue: [], skipped: [] };
      try {
        rankedData = JSON.parse(fs.readFileSync(path.join(config.runDir, 'queue.json'), 'utf8'));
      } catch (_e) {}

      let results = [];
      if (resultsCache && resultsCache.resultsJson) {
        results = JSON.parse(resultsCache.resultsJson);
      } else {
        const state = loadState(config.runDir);
        const queueItems = rankedData.queue || [];
        results = queueItems.map(item => {
          const issue = item.issue || item;
          const st = state[issue.key] || {};
          return {
            key: issue.key,
            issue,
            status: st.status || 'pending',
            reasons: st.reasons || [],
            prUrl: st.prUrl
          };
        });
      }

      const reportPath = writeMorningReport({
        runDir: config.runDir,
        date: config.date,
        queue: rankedData.queue || [],
        skipped: rankedData.skipped || [],
        results,
        startedAt,
        finishedAt: new Date().toISOString(),
        modelName: config.model.name,
        agentNote: arg.agentNote || ''
      });
      return { reportPath };
    }
  }));

  const modelInstance = createModel(config);
  const providers = new ProviderRegistry();
  providers.register(modelInstance);

  const rankerSpec = {
    id: 'ranker',
    name: 'Queue Prioritizer',
    instructions: 'Review ranked issue queue JSON and provide a terse prioritization note explaining security rationale.',
    model: modelInstance.id,
    tools: []
  };

  const reporterSpec = {
    id: 'reporter',
    name: 'Summary Reporter',
    instructions: 'Review fix results JSON and draft an honest executive summary.',
    model: modelInstance.id,
    tools: []
  };

  const runtime = new OmegaRuntime({ tools: registry, providers });

  const workflow = defineWorkflow({
    id: 'nightcrew-workflow',
    name: 'Nightcrew Autonomous Remediation',
    steps: [
      inputStep(),
      toolStep('scan_issues', 'scan_issues', { arguments: { runId: '{{input.date}}' } }),
      toolStep('rank_issues', 'rank_issues', { arguments: { runId: '{{input.runDir}}' } }),
      agentStep('ranker', rankerSpec, { input: 'Review queue: {{nodes.rank_issues.content.queueJson}}' }),
      toolStep('fix_queue', 'fix_queue', { arguments: { runId: '{{input.runDir}}' } }),
      agentStep('reporter', reporterSpec, { input: 'Review results: {{nodes.fix_queue.content.resultsJson}}' }),
      toolStep('write_report', 'write_report', { arguments: { agentNote: '{{nodes.reporter.content}}' } }),
      outputStep('final', { inputFrom: 'nodes.write_report.content' })
    ]
  }).workflow;

  const checkpointPath = path.join(config.runDir, 'checkpoint.json');
  const checkpointsLog = path.join(config.runDir, 'checkpoints.jsonl');

  // Omega library checkpoint saver (cookbook 39 pattern): write-through
  // tmp+rename at every superstep, awaited before the next step starts
  // (durability: 'sync'). The CLI `omega workflow run` does not checkpoint
  // mid-run, so the crew always runs through AgentWorkflowRunner directly.
  const onCheckpoint = (checkpoint, context) => {
    const data = JSON.stringify({ workflowRunId: context.workflowRunId, checkpoint }, null, 2);
    const tmp = checkpointPath + '.tmp';
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, checkpointPath);
    fs.appendFileSync(checkpointsLog, JSON.stringify({
      ts: new Date().toISOString(),
      phase: checkpoint.phase,
      superstep: checkpoint.superstep,
      completed: checkpoint.completedNodeIds,
      next: checkpoint.nextNodeIds
    }) + '\n');
    heartbeat(config.runDir, { checkpointSuperstep: checkpoint.superstep, phase: checkpoint.phase });
  };

  const runner = new AgentWorkflowRunner({
    runtime,
    agents: [rankerSpec, reporterSpec],
    onCheckpoint,
    durability: 'sync'
  });

  let runResult;
  if (config.resume && fs.existsSync(checkpointPath)) {
    try {
      const saved = JSON.parse(fs.readFileSync(checkpointPath, 'utf8'));
      const phase = saved.checkpoint?.phase;
      const nextNodeIds = saved.checkpoint?.nextNodeIds || [];
      if (phase === 'finished' || nextNodeIds.length === 0) {
        logger.info('Previous run already completed, skipping resume', { phase, nextNodeIds });
        const reportPath = path.join(config.runDir, 'morning-report.md');
        return { status: 'already-complete', runDir: config.runDir, reportPath };
      }
      logger.info('Resuming workflow from checkpoint', { superstep: saved.checkpoint?.superstep, next: nextNodeIds });
      runResult = await runner.resume(
        workflow,
        { input: { date: config.date, runDir: config.runDir } },
        { checkpoint: saved.checkpoint, runId: saved.workflowRunId }
      );
      logger.info('Resumed run completed/next node ids', { nextNodeIds });
    } catch (err) {
      logger.warn('Failed to resume from checkpoint, starting fresh', { error: err.message });
      runResult = await runner.run(workflow, { input: { date: config.date, runDir: config.runDir } });
    }
  } else {
    runResult = await runner.run(workflow, { input: { date: config.date, runDir: config.runDir } });
  }

  logger.info('Workflow run completed', {
    status: runResult.status,
    supersteps: runResult.supersteps,
    workflowRunId: runResult.id
  });
  const reportPath = path.join(config.runDir, 'morning-report.md');
  return { status: 'complete', runDir: config.runDir, reportPath };
}
