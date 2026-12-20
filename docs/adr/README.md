# Architecture Decision Records

An ADR is a short note that records a decision that is hard to reverse, and why it was made. Read them to learn why the code looks the way it does. Don't undo one without writing a new ADR that replaces it.

## How decisions get made

1. **Propose.** Open a [Proposal issue](../../issues/new?template=proposal.yml) (or a Discussion, for an open question). Anyone can comment.
2. **Decide.** When the discussion settles, a maintainer or the proposer opens a PR that adds an ADR from [0000-template.md](0000-template.md). Link the issue. The PR is where the wording gets reviewed.
3. **Record.** Merge it. Status is `Accepted`.
4. **Change your mind.** Add a new ADR and set the old one to `Superseded by NNNN`. Don't rewrite history in the old one.

For how this fits with issues and pull requests, see the [feature flow](../../CONTRIBUTING.md#feature-flow).

Write an ADR only when the decision is hard to reverse or would surprise a newcomer. Small choices belong in the PR description.

## Index

| ADR | Decision | Status |
|-----|----------|--------|
| [0001](0001-bind-ports-to-loopback.md) | Publish every port on 127.0.0.1 by default | Accepted |
| [0002](0002-validate-api-keys-in-route-handlers.md) | Validate API keys in route handlers, not middleware | Accepted |
| [0003](0003-block-private-ranges-for-workloads.md) | Workloads can't reach private address ranges in local mode | Accepted |
| [0004](0004-local-and-cloud-are-separate-paths.md) | Local and cloud are separate paths with one API contract | Accepted |
| [0005](0005-optional-lan-access-to-workloads.md) | Optional LAN access to workloads, off by default | Proposed |

## Specs

`docs/spec/` is for contracts other software depends on, such as the REST and MCP interfaces. A spec describes what the interface does today. A change to it needs a PR that updates the spec and, if the change is hard to reverse, an ADR.
