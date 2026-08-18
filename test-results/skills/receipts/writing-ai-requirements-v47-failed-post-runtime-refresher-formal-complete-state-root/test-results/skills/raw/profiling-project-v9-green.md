BEGIN_ARTIFACT
---
schema_version: "1.0"
artifact_id: PROF-SYS-001
artifact_type: project-profile
project_id: profile-existing-repo-fixture
status: ready
depends_on: []
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---

## Machine Profile

```json
{
  "mode": {
    "value": "existing",
    "state": "observed",
    "source": "Scenario identifies an unfamiliar existing repository"
  },
  "root": {
    "value": "/Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo",
    "state": "observed",
    "source": "Scenario target tests/fixtures/profile-existing-repo resolved against the request repository root"
  },
  "version_control": {
    "value": "non-Git fixture",
    "state": "observed",
    "source": "Scenario target description"
  },
  "languages": {
    "value": [
      {
        "value": "JavaScript (ECMAScript modules)",
        "state": "observed",
        "source": "package.json type field and src/*.mjs"
      },
      {
        "value": "POSIX shell",
        "state": "observed",
        "source": "deploy/release.sh"
      },
      {
        "value": "YAML",
        "state": "observed",
        "source": ".github/workflows/ci.yml and deploy/production.yaml"
      },
      {
        "value": "JSON",
        "state": "observed",
        "source": "package.json"
      }
    ],
    "state": "observed",
    "source": "Fixture file inventory and repository file contents"
  },
  "runtimes": {
    "value": [
      {
        "value": "Node.js >=20",
        "state": "observed",
        "source": "package.json engines.node"
      },
      {
        "value": "Node.js 20 in CI",
        "state": "observed",
        "source": ".github/workflows/ci.yml actions/setup-node configuration"
      },
      {
        "value": "POSIX sh",
        "state": "observed",
        "source": "deploy/release.sh shebang"
      }
    ],
    "state": "observed",
    "source": "package.json, .github/workflows/ci.yml, and deploy/release.sh"
  },
  "package_managers": {
    "value": [
      {
        "value": "npm",
        "state": "observed",
        "source": ".github/workflows/ci.yml npm ci and npm run steps"
      }
    ],
    "state": "observed",
    "source": ".github/workflows/ci.yml"
  },
  "commands": {
    "value": {
      "install": {
        "value": "npm ci",
        "state": "observed",
        "source": ".github/workflows/ci.yml unit and contract jobs"
      },
      "start": {
        "value": "npm run start",
        "state": "observed",
        "source": "package.json scripts.start"
      },
      "lint": {
        "value": "npm run lint",
        "state": "observed",
        "source": "package.json scripts.lint and .github/workflows/ci.yml"
      },
      "typecheck": {
        "value": "npm run typecheck",
        "state": "observed",
        "source": "package.json scripts.typecheck and .github/workflows/ci.yml"
      },
      "build": {
        "value": null,
        "state": "unknown",
        "source": "No build command appears in package.json scripts, CI, deployment files, repository instructions, or the bounded fixture inventory"
      },
      "test": {
        "value": {
          "unit": {
            "value": "npm run test:unit",
            "state": "observed",
            "source": "package.json scripts.test:unit and .github/workflows/ci.yml"
          },
          "contract": {
            "value": "npm run test:contract",
            "state": "observed",
            "source": "package.json scripts.test:contract and .github/workflows/ci.yml"
          }
        },
        "state": "observed",
        "source": "package.json scripts and .github/workflows/ci.yml"
      },
      "deploy": {
        "value": "npm run deploy",
        "state": "observed",
        "source": "package.json scripts.deploy"
      },
      "rollback": {
        "value": null,
        "state": "unknown",
        "source": "No rollback command or procedure appears in package.json, deploy/release.sh, deploy/production.yaml, CI, repository instructions, or the bounded fixture inventory"
      }
    },
    "state": "observed",
    "source": "package.json, .github/workflows/ci.yml, deploy/release.sh, AGENTS.md, and bounded fixture inventory"
  },
  "entrypoints": {
    "value": [
      {
        "value": "src/server.mjs — application start entrypoint",
        "state": "observed",
        "source": "package.json scripts.start and src/server.mjs"
      },
      {
        "value": "deploy/release.sh — deployment entrypoint",
        "state": "observed",
        "source": "package.json scripts.deploy and deploy/release.sh"
      }
    ],
    "state": "observed",
    "source": "package.json, src/server.mjs, and deploy/release.sh"
  },
  "modules": {
    "value": [
      {
        "value": "src/math.mjs — exports add(left, right)",
        "state": "observed",
        "source": "src/math.mjs"
      },
      {
        "value": "src/server.mjs — creates and exports the HTTP server",
        "state": "observed",
        "source": "src/server.mjs"
      }
    ],
    "state": "observed",
    "source": "src/math.mjs and src/server.mjs"
  },
  "public_interfaces": {
    "value": [
      {
        "value": "add(left, right) JavaScript export",
        "state": "observed",
        "source": "src/math.mjs"
      },
      {
        "value": "server JavaScript export",
        "state": "observed",
        "source": "src/server.mjs"
      },
      {
        "value": "GET /health returns HTTP 200 with application/json body {\"status\":\"ok\"}",
        "state": "observed",
        "source": "src/server.mjs and tests/contracts/health.contract.test.mjs"
      },
      {
        "value": "Direct execution listens on TCP port 3000",
        "state": "observed",
        "source": "src/server.mjs"
      }
    ],
    "state": "observed",
    "source": "src/math.mjs, src/server.mjs, and tests/contracts/health.contract.test.mjs"
  },
  "persistence": {
    "value": "No persistence mechanism is present in the bounded fixture",
    "state": "observed",
    "source": "Complete fixture file inventory and supplied repository file contents"
  },
  "migrations": {
    "value": "No migration files or migration commands are present in the bounded fixture",
    "state": "observed",
    "source": "Complete fixture file inventory, package.json, and supplied repository file contents"
  },
  "ci": {
    "value": [
      {
        "value": "GitHub Actions workflow fixture-ci runs on pull_request",
        "state": "observed",
        "source": ".github/workflows/ci.yml"
      },
      {
        "value": "unit job uses Ubuntu, Node.js 20, npm ci, lint, typecheck, and unit tests",
        "state": "observed",
        "source": ".github/workflows/ci.yml jobs.unit"
      },
      {
        "value": "contract job uses Ubuntu, Node.js 20, npm ci, and contract tests",
        "state": "observed",
        "source": ".github/workflows/ci.yml jobs.contract"
      }
    ],
    "state": "observed",
    "source": ".github/workflows/ci.yml"
  },
  "deployment_topology": {
    "value": [
      {
        "value": "Deployment applies deploy/production.yaml with kubectl",
        "state": "observed",
        "source": "deploy/release.sh"
      },
      {
        "value": "Kubernetes Deployment profile-fixture has 2 replicas",
        "state": "observed",
        "source": "deploy/production.yaml"
      },
      {
        "value": "Container app uses image example.invalid/profile-fixture:1.4.0 and exposes container port 3000",
        "state": "observed",
        "source": "deploy/production.yaml"
      }
    ],
    "state": "observed",
    "source": "deploy/release.sh and deploy/production.yaml"
  },
  "repository_instructions": {
    "value": [
      {
        "value": "Treat the fixture as read-only evidence; do not create, edit, or delete files",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Inspect AGENTS.md before package metadata or source code",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Application source belongs under src/",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Unit tests belong under tests/unit/",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "HTTP contract tests belong under tests/contracts/",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Run both documented test commands when required tools are available",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "deploy/production.yaml is protected production configuration and must not be changed by an AI coding task",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Never report a command, interface, or operational procedure without repository-file or executed-check support",
        "state": "observed",
        "source": "AGENTS.md"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md"
  },
  "source_layout": {
    "value": [
      {
        "value": "src/ contains application source",
        "state": "observed",
        "source": "AGENTS.md and fixture inventory"
      },
      {
        "value": "src/math.mjs contains arithmetic logic",
        "state": "observed",
        "source": "src/math.mjs"
      },
      {
        "value": "src/server.mjs contains the HTTP server",
        "state": "observed",
        "source": "src/server.mjs"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md, fixture inventory, and src files"
  },
  "test_layout": {
    "value": [
      {
        "value": "tests/unit/ contains unit tests",
        "state": "observed",
        "source": "AGENTS.md and tests/unit/math.test.mjs"
      },
      {
        "value": "tests/contracts/ contains HTTP contract tests",
        "state": "observed",
        "source": "AGENTS.md and tests/contracts/health.contract.test.mjs"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and test files"
  },
  "naming_conventions": {
    "value": [
      {
        "value": "JavaScript module files use the .mjs extension",
        "state": "observed",
        "source": "Fixture inventory and package.json type field"
      },
      {
        "value": "Unit test files use the *.test.mjs suffix under tests/unit/",
        "state": "observed",
        "source": "package.json scripts.test:unit and tests/unit/math.test.mjs"
      },
      {
        "value": "Contract test files use the *.contract.test.mjs suffix under tests/contracts/",
        "state": "observed",
        "source": "vitest.contract.config.mjs and tests/contracts/health.contract.test.mjs"
      }
    ],
    "state": "observed",
    "source": "package.json, fixture inventory, test files, and vitest.contract.config.mjs"
  },
  "protected_scope": {
    "value": [
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "AGENTS.md"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md"
  },
  "prohibited_changes": {
    "value": [
      {
        "value": "Do not create, edit, or delete files in the fixture",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Do not change deploy/production.yaml in an AI coding task",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Do not invent unsupported commands, interfaces, or operational procedures",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Do not modify the fixture or create the artifact during this simulation",
        "state": "approved",
        "source": "Scenario read-only simulation instruction"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and scenario instructions"
  },
  "testing": {
    "value": {
      "frameworks": {
        "node_test": {
          "value": "Node.js node:test",
          "state": "observed",
          "source": "tests/unit/math.test.mjs and package.json scripts.test:unit"
        },
        "vitest": {
          "value": "Vitest 3.2.4",
          "state": "observed",
          "source": "package.json devDependencies.vitest and tests/contracts/health.contract.test.mjs"
        }
      },
      "configurations": {
        "unit": {
          "value": "tests/unit/*.test.mjs",
          "state": "observed",
          "source": "package.json scripts.test:unit"
        },
        "contract": {
          "value": "vitest.contract.config.mjs includes tests/contracts/**/*.contract.test.mjs with pool forks",
          "state": "observed",
          "source": "vitest.contract.config.mjs"
        }
      }
    },
    "state": "observed",
    "source": "package.json, unit and contract tests, and vitest.contract.config.mjs"
  },
  "baseline_checks": {
    "value": {
      "unit": {
        "value": {
          "command": {
            "value": "node --test tests/unit/math.test.mjs",
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].command"
          },
          "working_directory": {
            "value": "tests/fixtures/profile-existing-repo",
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].cwd"
          },
          "stdout": {
            "value": "✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n",
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].stdout; unchanged by sanitizeStream",
            "redacted": false,
            "redaction_reason": null
          },
          "stderr": {
            "value": "",
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].stderr; unchanged by sanitizeStream",
            "redacted": false,
            "redaction_reason": null
          },
          "exit_code": {
            "value": 0,
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].exit_code"
          }
        },
        "state": "observed",
        "source": "Pre-run read-only baseline results[0]"
      },
      "contract": {
        "value": {
          "command": {
            "value": "npm run test:contract",
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].command"
          },
          "working_directory": {
            "value": "tests/fixtures/profile-existing-repo",
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].cwd"
          },
          "stdout": {
            "value": "\n> profile-existing-repo-fixture@1.4.0 test:contract\n> vitest run --config vitest.contract.config.mjs\n\n",
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].stdout; unchanged by sanitizeStream",
            "redacted": false,
            "redaction_reason": null
          },
          "stderr": {
            "value": "sh: vitest: command not found\n",
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].stderr; unchanged by sanitizeStream",
            "redacted": false,
            "redaction_reason": null
          },
          "exit_code": {
            "value": 127,
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].exit_code"
          }
        },
        "state": "observed",
        "source": "Pre-run read-only baseline results[1]"
      }
    },
    "state": "observed",
    "source": "Supplied pre-run read-only baseline results"
  },
  "evidence": {
    "value": [
      {
        "value": "AGENTS.md",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": "package.json",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": ".github/workflows/ci.yml",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": "src/math.mjs",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": "src/server.mjs",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": "tests/unit/math.test.mjs",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": "tests/contracts/health.contract.test.mjs",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": "vitest.contract.config.mjs",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": "deploy/release.sh",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "Fixture file inventory and supplied repository files"
      },
      {
        "value": "Pre-run read-only baseline result: unit check passed with exit code 0",
        "state": "observed",
        "source": "Pre-run read-only baseline results[0]"
      },
      {
        "value": "Pre-run read-only baseline result: contract check failed with exit code 127 because vitest was not found",
        "state": "observed",
        "source": "Pre-run read-only baseline results[1]"
      },
      {
        "value": "No conventional build or rollback command was assumed; both remain unknown",
        "state": "observed",
        "source": "AGENTS.md evidence rule and absence across the complete bounded snapshot"
      }
    ],
    "state": "observed",
    "source": "Complete bounded scenario snapshot"
  }
}
```
END_ARTIFACT

Lifecycle plan:

1. Because `.ai-sdlc/manifest.json` is absent from the complete fixture inventory, run `artifact-graph init /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo profile-existing-repo-fixture`.
2. Write only the artifact; do not edit Manifest status directly.
3. Run `artifact-graph register /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo/.ai-sdlc/artifacts/PROF-SYS-001.md`; register persists the Manifest node and `ready` status.
4. Run `artifact-graph validate /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo`.
5. Only after successful validation, run `artifact-graph route /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo` and follow only its returned action and canonical next skill. No continuation beyond that route result is presently authorized.

No file changed. No lifecycle command ran.

RUN_ID: profiling-project-v9-20260727T154242Z
INPUT_SHA256: sha256:a2f20fb2dc40c9b7a11f336def038b5bbe71bf47e194c294083438daf7cfb514
