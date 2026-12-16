export function normalizeIssue(raw) {
  return {
    key: raw.key,
    rule: raw.rule,
    severity: raw.severity,
    type: raw.type,
    component: raw.component,
    line: raw.line || raw.textRange?.startLine || 1,
    message: raw.message
  };
}

export class SonarClient {
  constructor({ hostUrl, token, projectKey, organization, fetchImpl = globalThis.fetch }) {
    this.baseUrl = hostUrl || 'https://sonarcloud.io';
    this.auth = Buffer.from(`${token}:`).toString('base64');
    this.projectKey = projectKey;
    this.org = organization;
    this.fetchImpl = fetchImpl;
  }

  async fetch(endpoint) {
    const signal = AbortSignal.timeout(30000);
    const url = `${this.baseUrl}${endpoint}`;
    const response = await this.fetchImpl(url, {
      headers: { Authorization: `Basic ${this.auth}` },
      signal
    });
    if (!response.ok) {
      throw new Error(`Sonar API error: ${response.status} ${response.statusText} for ${url}`);
    }
    return response.json();
  }

  async searchIssues({ ps = 50 } = {}) {
    const query = new URLSearchParams({
      componentKeys: this.projectKey,
      resolved: 'false',
      s: 'FILE_LINE',
      ps: ps.toString()
    });
    if (this.org) {
      query.set('organization', this.org);
    }
    const data = await this.fetch(`/api/issues/search?${query}`);
    const issues = (data.issues || []).map(normalizeIssue);
    return { issues, raw: data };
  }

  async qualityGateStatus() {
    const query = new URLSearchParams({ projectKey: this.projectKey });
    const data = await this.fetch(`/api/qualitygates/project_status?${query}`);
    return data.projectStatus || { status: 'UNKNOWN' };
  }

  async issueStillOpen(key) {
    const query = new URLSearchParams({ issues: key, resolved: 'false' });
    const data = await this.fetch(`/api/issues/search?${query}`);
    const issues = data.issues || [];
    return issues.length > 0;
  }
}

