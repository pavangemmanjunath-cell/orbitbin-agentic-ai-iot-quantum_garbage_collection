# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.1.x (the live sites) | Yes |
| Older | No |

## Report a vulnerability

Please report privately, through GitHub's **private vulnerability reporting**: open the
**Security** tab of this repository and choose **Report a vulnerability**. Do not open a public
issue, and do not include real keys or personal data in the report.

Useful to include: the page or file, the steps, what you expected and what happened, and the
browser. You should get a first answer within 14 days. This is a one-person demonstration
project, so fixes are made on a best-effort basis.

## Scope

In scope: the three public sites, the "Your AI key" panel, the website actions and cross-site
calls, the Python server, and the build and deploy tools.

Out of scope: the challenge's vendored runtime in `vendor/agentify/` (report to
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web)), third-party
AI providers, and denial-of-service tests against the public sites.

Please do not test with other people's keys or data, and do not run load tests against the
public sites or the public map services.

## If you find a secret

If you find an API key or other secret in this repository or on the sites, report it privately
as above. Do not use it.

## How OrbitBin protects visitors

See [documentation/SECURITY_MODEL.md](documentation/SECURITY_MODEL.md).
