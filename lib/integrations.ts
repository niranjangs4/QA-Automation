export type IntegrationKey =
  | 'jira'
  | 'xray'
  | 'github'
  | 'functionize'
  | 'postqode'
  | 'saucelabs'
  | 'playwright'
  | 'jenkins'
  | 'cypress'
  | 'selenium'
  | 'gitlab'

export interface IntegrationDefinition {
  key: IntegrationKey
  name: string
  desc: string
  landingVisible?: boolean
  fields: Array<{
    key: string
    label: string
    type?: 'text' | 'password' | 'url' | 'email'
    required?: boolean
    placeholder?: string
    minLength?: number
  }>
}

export const INTEGRATIONS: IntegrationDefinition[] = [
  {
    key: 'jira',
    name: 'Jira',
    desc: 'Story & ticket sync',
    landingVisible: true,
    fields: [
      { key: 'email', label: 'Email ID', type: 'email', required: true, placeholder: 'you@company.com' },
      { key: 'baseUrl', label: 'Jira URL', type: 'url', required: true, placeholder: 'https://your-company.atlassian.net' },
      { key: 'token', label: 'API Token', type: 'password', required: true, placeholder: '••••••••••••••••', minLength: 8 },
      { key: 'projectKey', label: 'Project Key', type: 'text', required: false, placeholder: 'PROJ' },
    ],
  },
  {
    key: 'xray',
    name: 'Xray',
    desc: 'Test execution results',
    landingVisible: true,
    fields: [
      { key: 'clientId', label: 'Client ID', type: 'text', required: true, placeholder: 'xray-client-id' },
      { key: 'clientSecret', label: 'Client Secret', type: 'password', required: true, placeholder: '••••••••••••••••', minLength: 8 },
      { key: 'cloudUrl', label: 'Xray URL', type: 'url', required: true, placeholder: 'https://xray.cloud.getxray.app' },
    ],
  },
  {
    key: 'github',
    name: 'GitHub',
    desc: 'Script repository',
    landingVisible: true,
    fields: [
      { key: 'org', label: 'Organization / User', type: 'text', required: true, placeholder: 'acme-org' },
      { key: 'repo', label: 'Repository', type: 'text', required: true, placeholder: 'qa-automation' },
      { key: 'token', label: 'Personal Access Token', type: 'password', required: true, placeholder: 'ghp_...', minLength: 20 },
    ],
  },
  {
    key: 'functionize',
    name: 'Functionize',
    desc: 'AI-powered testing platform',
    landingVisible: true,
    fields: [
      { key: 'email', label: 'Email ID', type: 'email', required: true, placeholder: 'you@company.com' },
      { key: 'team', label: 'Team Name', type: 'text', required: true, placeholder: 'qa-team' },
      { key: 'apiKey', label: 'API Key', type: 'password', required: true, placeholder: '••••••••••••••••', minLength: 12 },
    ],
  },
  {
    key: 'postqode',
    name: 'Postqode',
    desc: 'API test orchestration',
    landingVisible: true,
    fields: [
      { key: 'email', label: 'Email ID', type: 'email', required: true, placeholder: 'you@company.com' },
      { key: 'workspaceUrl', label: 'Workspace URL', type: 'url', required: true, placeholder: 'https://app.postqode.com' },
      { key: 'apiToken', label: 'API Token', type: 'password', required: true, placeholder: '••••••••••••••••', minLength: 12 },
    ],
  },
  {
    key: 'saucelabs',
    name: 'SauceLabs',
    desc: 'Cross-browser cloud execution',
    landingVisible: true,
    fields: [
      { key: 'username', label: 'Sauce Username', type: 'text', required: true, placeholder: 'qa-user' },
      { key: 'accessKey', label: 'Access Key', type: 'password', required: true, placeholder: '••••••••••••••••', minLength: 12 },
      { key: 'region', label: 'Region URL', type: 'url', required: true, placeholder: 'https://ondemand.us-west-1.saucelabs.com' },
    ],
  },
  {
    key: 'playwright',
    name: 'Playwright',
    desc: 'Browser automation',
    landingVisible: true,
    fields: [
      { key: 'projectPath', label: 'Project Path', type: 'text', required: true, placeholder: 'C:/repos/qa-tests' },
      { key: 'nodeVersion', label: 'Node Version', type: 'text', required: true, placeholder: 'v22.x' },
    ],
  },
  {
    key: 'jenkins',
    name: 'Jenkins',
    desc: 'CI/CD pipelines',
    landingVisible: true,
    fields: [
      { key: 'baseUrl', label: 'Jenkins URL', type: 'url', required: true, placeholder: 'https://jenkins.company.com' },
      { key: 'username', label: 'Username', type: 'text', required: true, placeholder: 'qa-bot' },
      { key: 'apiToken', label: 'API Token', type: 'password', required: true, placeholder: '••••••••••••••••', minLength: 8 },
    ],
  },
  {
    key: 'cypress',
    name: 'Cypress',
    desc: 'E2E test runner',
    landingVisible: true,
    fields: [
      { key: 'projectId', label: 'Project ID', type: 'text', required: true, placeholder: 'abc123' },
      { key: 'recordKey', label: 'Record Key', type: 'password', required: true, placeholder: '••••••••••••••••', minLength: 8 },
    ],
  },
  {
    key: 'selenium',
    name: 'Selenium',
    desc: 'Web automation',
    landingVisible: true,
    fields: [
      { key: 'gridUrl', label: 'Selenium Grid URL', type: 'url', required: true, placeholder: 'http://localhost:4444/wd/hub' },
      { key: 'browser', label: 'Default Browser', type: 'text', required: true, placeholder: 'chrome' },
    ],
  },
  {
    key: 'gitlab',
    name: 'GitLab',
    desc: 'Source control & CI',
    landingVisible: true,
    fields: [
      { key: 'group', label: 'Group / Namespace', type: 'text', required: true, placeholder: 'acme-group' },
      { key: 'repo', label: 'Repository', type: 'text', required: true, placeholder: 'qa-automation' },
      { key: 'token', label: 'Access Token', type: 'password', required: true, placeholder: 'glpat-...', minLength: 20 },
    ],
  },
]

export const LANDING_INTEGRATIONS = INTEGRATIONS.filter((integration) => integration.landingVisible)
