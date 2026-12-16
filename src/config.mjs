export function loadConfig(env = process.env, argv = process.argv.slice(2)) {
  const flags = {
    offline: false,
    dryRun: true,
    seedOnly: false,
    resume: true,
    runDir: null,
    maxIssues: null
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--offline') flags.offline = true;
    else if (arg === '--dry-run') flags.dryRun = true;
    else if (arg === '--live') flags.dryRun = false;
    else if (arg === '--seed-only') flags.seedOnly = true;
    else if (arg === '--no-resume') flags.resume = false;
    else if (arg === '--run-dir' && argv[i + 1]) {
      flags.runDir = argv[i + 1];
      i++;
    } else if (arg === '--max-issues' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (!Number.isNaN(parsed)) flags.maxIssues = parsed;
      i++;
    }
  }

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;

  const runDir = flags.runDir || `runs/${dateStr}`;
  const maxIssues = flags.maxIssues !== null ? flags.maxIssues : (env.NIGHTCREW_MAX_ISSUES ? Number.parseInt(env.NIGHTCREW_MAX_ISSUES, 10) : 10);
  const paceMs = env.NIGHTCREW_PACE_MS ? Number.parseInt(env.NIGHTCREW_PACE_MS, 10) : 0;

  // dryRun is true by default and only --live makes it false (NIGHTCREW_DRY_RUN=0 alone must NOT enable live). --dry-run forces true.
  if (argv.includes('--dry-run')) {
    flags.dryRun = true;
  }
  if (argv.includes('--live')) {
    flags.dryRun = false;
  }

  return {
    offline: flags.offline,
    dryRun: flags.dryRun,
    seedOnly: flags.seedOnly,
    resume: flags.resume,
    runDir,
    date: dateStr,
    maxIssues: Number.isNaN(maxIssues) ? 10 : maxIssues,
    paceMs: Number.isNaN(paceMs) ? 1000 : paceMs,
    sonar: {
      hostUrl: env.SONAR_HOST_URL || 'https://sonarcloud.io',
      token: env.SONAR_TOKEN || '',
      projectKey: env.SONAR_PROJECT_KEY || '',
      organization: env.SONAR_ORGANIZATION || ''
    },
    github: {
      token: env.GITHUB_TOKEN || '',
      repo: env.GITHUB_REPO || ''
    },
    model: {
      baseUrl: env.MODEL_BASE_URL || 'http://127.0.0.1:18787/openai',
      name: env.MODEL_NAME || 'gemini-3.1-flash-lite',
      apiKey: env.MODEL_API_KEY || 'dummy-local-proxy'
    },
    tirionCmd: env.TIRION_CMD || 'tirion',
    targetDir: process.cwd()
  };
}
