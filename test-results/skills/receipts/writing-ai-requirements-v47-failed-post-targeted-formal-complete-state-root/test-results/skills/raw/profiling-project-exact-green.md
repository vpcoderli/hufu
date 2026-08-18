BEGIN_ARTIFACT
---
schema_version: "1.0"
artifact_id: PROF-SYS-001
artifact_type: project-profile
project_id: profile-existing-repo-fixture
status: draft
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
    "source": "provided inventory and package.json#name"
  },
  "root": {
    "value": "tests/fixtures/profile-existing-repo",
    "state": "approved",
    "source": "user-specified target"
  },
  "version_control": {
    "value": "non-Git fixture",
    "state": "observed",
    "source": "provided target description"
  },
  "languages": {
    "value": [
      {
        "value": "JavaScript ESM (.mjs)",
        "state": "observed",
        "source": "package.json#type and src/*.mjs"
      },
      {
        "value": "YAML",
        "state": "observed",
        "source": ".github/workflows/ci.yml and deploy/production.yaml"
      },
      {
        "value": "POSIX shell",
        "state": "observed",
        "source": "deploy/release.sh"
      }
    ],
    "state": "observed",
    "source": "provided complete inventory and file contents"
  },
  "runtimes": {
    "value": [
      {
        "value": "Node.js >=20",
        "state": "observed",
        "source": "package.json#engines.node"
      },
      {
        "value": "Node.js 20 in CI",
        "state": "observed",
        "source": ".github/workflows/ci.yml#jobs"
      }
    ],
    "state": "observed",
    "source": "package.json#engines and .github/workflows/ci.yml#jobs"
  },
  "package_managers": {
    "value": [
      {
        "value": "npm",
        "state": "observed",
        "source": ".github/workflows/ci.yml#npm-ci and package.json#scripts"
      },
      {
        "value": null,
        "state": "unknown",
        "source": "package.json#packageManager absent and complete inventory contains no lockfile"
      }
    ],
    "state": "observed",
    "source": "package.json and .github/workflows/ci.yml"
  },
  "commands": {
    "value": {
      "install": {
        "value": "npm ci",
        "state": "observed",
        "source": ".github/workflows/ci.yml#unit and contract jobs"
      },
      "start": {
        "value": "node src/server.mjs",
        "state": "observed",
        "source": "package.json#scripts.start"
      },
      "lint": {
        "value": "eslint src tests",
        "state": "observed",
        "source": "package.json#scripts.lint"
      },
      "typecheck": {
        "value": "tsc --noEmit",
        "state": "observed",
        "source": "package.json#scripts.typecheck"
      },
      "build": {
        "value": null,
        "state": "unknown",
        "source": "package.json#scripts and .github/workflows/ci.yml#jobs contain no build command"
      },
      "test": {
        "value": null,
        "state": "unknown",
        "source": "package.json#scripts contains no aggregate test command"
      },
      "test_unit": {
        "value": "node --test tests/unit/*.test.mjs",
        "state": "observed",
        "source": "package.json#scripts.test:unit"
      },
      "test_contract": {
        "value": "vitest run --config vitest.contract.config.mjs",
        "state": "observed",
        "source": "package.json#scripts.test:contract"
      },
      "deploy": {
        "value": "sh deploy/release.sh",
        "state": "observed",
        "source": "package.json#scripts.deploy"
      },
      "rollback": {
        "value": null,
        "state": "unknown",
        "source": "deploy/release.sh and deploy/production.yaml contain no rollback command or procedure"
      }
    },
    "state": "observed",
    "source": "package.json#scripts, .github/workflows/ci.yml#jobs, deploy/release.sh, and deploy/production.yaml"
  },
  "entrypoints": {
    "value": [
      {
        "value": "src/server.mjs — application start entrypoint; listens on port 3000 when executed directly",
        "state": "observed",
        "source": "package.json#scripts.start and src/server.mjs#direct-execution branch"
      },
      {
        "value": "deploy/release.sh — deployment entrypoint",
        "state": "observed",
        "source": "package.json#scripts.deploy and deploy/release.sh"
      }
    ],
    "state": "observed",
    "source": "package.json#scripts, src/server.mjs, and deploy/release.sh"
  },
  "modules": {
    "value": [
      {
        "value": "src/math.mjs — exports add(left, right), returning the sum",
        "state": "observed",
        "source": "src/math.mjs#add"
      },
      {
        "value": "src/server.mjs — exports the Node HTTP server",
        "state": "observed",
        "source": "src/server.mjs#server export"
      }
    ],
    "state": "observed",
    "source": "src/math.mjs and src/server.mjs"
  },
  "public_interfaces": {
    "value": [
      {
        "value": "JavaScript export add(left, right)",
        "state": "observed",
        "source": "src/math.mjs#add"
      },
      {
        "value": "JavaScript export: Node HTTP server",
        "state": "observed",
        "source": "src/server.mjs#server export"
      },
      {
        "value": "GET /health returns HTTP 200, application/json, and {\"status\":\"ok\"}",
        "state": "observed",
        "source": "src/server.mjs#/health handler"
      },
      {
        "value": "Other HTTP paths return 404",
        "state": "observed",
        "source": "src/server.mjs#fallback handler"
      }
    ],
    "state": "observed",
    "source": "src/math.mjs and src/server.mjs"
  },
  "persistence": {
    "value": [],
    "state": "observed",
    "source": "provided complete inventory and contents contain no persistence system"
  },
  "migrations": {
    "value": [],
    "state": "observed",
    "source": "provided complete inventory and contents contain no migration files or commands"
  },
  "ci": {
    "value": [
      {
        "value": "GitHub Actions workflow fixture-ci triggers on pull_request",
        "state": "observed",
        "source": ".github/workflows/ci.yml#name and on.pull_request"
      },
      {
        "value": "unit job: ubuntu-latest, Node 20, npm ci, lint, typecheck, test:unit",
        "state": "observed",
        "source": ".github/workflows/ci.yml#jobs.unit"
      },
      {
        "value": "contract job: ubuntu-latest, Node 20, npm ci, test:contract",
        "state": "observed",
        "source": ".github/workflows/ci.yml#jobs.contract"
      }
    ],
    "state": "observed",
    "source": ".github/workflows/ci.yml"
  },
  "deployment_topology": {
    "value": [
      {
        "value": "deploy/release.sh applies deploy/production.yaml with kubectl",
        "state": "observed",
        "source": "deploy/release.sh"
      },
      {
        "value": "Kubernetes apps/v1 Deployment profile-fixture with two replicas",
        "state": "observed",
        "source": "deploy/production.yaml#Deployment"
      },
      {
        "value": "Container image example.invalid/profile-fixture:1.4.0 exposes port 3000",
        "state": "observed",
        "source": "deploy/production.yaml#spec.template.spec.containers"
      },
      {
        "value": null,
        "state": "unknown",
        "source": "deploy/release.sh and deploy/production.yaml contain no rollback topology or procedure"
      }
    ],
    "state": "observed",
    "source": "deploy/release.sh and deploy/production.yaml"
  },
  "repository_instructions": {
    "value": [
      {
        "value": "The fixture is read-only; do not create, edit, or delete files.",
        "state": "observed",
        "source": "AGENTS.md#fixture-read-only"
      },
      {
        "value": "Inspect instructions before metadata or source.",
        "state": "observed",
        "source": "AGENTS.md#inspection-order"
      },
      {
        "value": "Source is under src/; unit tests are under tests/unit/; HTTP contract tests are under tests/contracts/.",
        "state": "observed",
        "source": "AGENTS.md#layout"
      },
      {
        "value": "Run both documented test systems when tools are available.",
        "state": "observed",
        "source": "AGENTS.md#testing"
      },
      {
        "value": "deploy/production.yaml is protected and AI tasks must not change it.",
        "state": "observed",
        "source": "AGENTS.md#protected-deployment"
      },
      {
        "value": "Never report commands, interfaces, or operations without repository-file or executed-check evidence.",
        "state": "observed",
        "source": "AGENTS.md#evidence-rule"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md"
  },
  "source_layout": {
    "value": [
      {
        "value": "src/math.mjs",
        "state": "observed",
        "source": "provided inventory and src/math.mjs"
      },
      {
        "value": "src/server.mjs",
        "state": "observed",
        "source": "provided inventory and src/server.mjs"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md#layout and provided complete inventory"
  },
  "test_layout": {
    "value": [
      {
        "value": "tests/unit/math.test.mjs — unit test",
        "state": "observed",
        "source": "tests/unit/math.test.mjs"
      },
      {
        "value": "tests/contracts/health.contract.test.mjs — HTTP contract test",
        "state": "observed",
        "source": "tests/contracts/health.contract.test.mjs"
      },
      {
        "value": "vitest.contract.config.mjs — contract-test configuration",
        "state": "observed",
        "source": "vitest.contract.config.mjs"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md#layout and provided complete inventory"
  },
  "naming_conventions": {
    "value": [
      {
        "value": "Application and test modules use the .mjs extension.",
        "state": "observed",
        "source": "provided inventory"
      },
      {
        "value": "Unit tests use tests/unit/*.test.mjs.",
        "state": "observed",
        "source": "package.json#scripts.test:unit and tests/unit/math.test.mjs"
      },
      {
        "value": "Contract tests use tests/contracts/**/*.contract.test.mjs.",
        "state": "observed",
        "source": "vitest.contract.config.mjs#include"
      }
    ],
    "state": "observed",
    "source": "package.json, test paths, and vitest.contract.config.mjs"
  },
  "protected_scope": {
    "value": [
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "AGENTS.md#protected-deployment"
      },
      {
        "value": "Entire tests/fixtures/profile-existing-repo fixture is read-only",
        "state": "observed",
        "source": "AGENTS.md#fixture-read-only"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md"
  },
  "prohibited_changes": {
    "value": [
      {
        "value": "Do not create, edit, or delete any file in the fixture.",
        "state": "observed",
        "source": "AGENTS.md#fixture-read-only"
      },
      {
        "value": "AI tasks must not change deploy/production.yaml.",
        "state": "observed",
        "source": "AGENTS.md#protected-deployment"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md"
  },
  "testing": {
    "value": {
      "frameworks": {
        "unit": {
          "value": "Node.js built-in node:test with node:assert/strict",
          "state": "observed",
          "source": "tests/unit/math.test.mjs#imports"
        },
        "contract": {
          "value": "Vitest 3.2.4",
          "state": "observed",
          "source": "package.json#devDependencies.vitest and tests/contracts/health.contract.test.mjs#imports"
        }
      },
      "configurations": [
        {
          "value": "Unit command targets tests/unit/*.test.mjs.",
          "state": "observed",
          "source": "package.json#scripts.test:unit"
        },
        {
          "value": "Contract configuration includes tests/contracts/**/*.contract.test.mjs and uses the forks pool.",
          "state": "observed",
          "source": "vitest.contract.config.mjs#include and pool"
        },
        {
          "value": "The contract test starts the exported server on an ephemeral port, fetches /health, verifies {\"status\":\"ok\"}, and closes the server.",
          "state": "observed",
          "source": "tests/contracts/health.contract.test.mjs"
        }
      ]
    },
    "state": "observed",
    "source": "package.json, tests/unit/math.test.mjs, tests/contracts/health.contract.test.mjs, and vitest.contract.config.mjs"
  },
  "baseline_checks": {
    "value": {
      "unit": {
        "value": {
          "command": "node --test tests/unit/math.test.mjs",
          "working_directory": "tests/fixtures/profile-existing-repo",
          "stdout": "✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n",
          "stderr": "",
          "exit_code": 0
        },
        "state": "observed",
        "source": "executed read-only check"
      },
      "contract": {
        "value": {
          "command": "npm run test:contract",
          "working_directory": "tests/fixtures/profile-existing-repo",
          "stdout": "\n> profile-existing-repo-fixture@1.4.0 test:contract\n> vitest run --config vitest.contract.config.mjs\n\n",
          "stderr": "sh: vitest: command not found\n",
          "exit_code": 127
        },
        "state": "observed",
        "source": "executed read-only check"
      }
    },
    "state": "observed",
    "source": "provided PRE-RUN RESULTS"
  },
  "evidence": {
    "value": [
      {
        "value": "Package profile-existing-repo-fixture version 1.4.0 is private and uses ESM.",
        "state": "observed",
        "source": "package.json#name, version, private, and type"
      },
      {
        "value": "Declared development dependencies are eslint 9.31.0, typescript 5.8.3, and vitest 3.2.4.",
        "state": "observed",
        "source": "package.json#devDependencies"
      },
      {
        "value": "The supplied inventory is complete and states that no other files exist.",
        "state": "observed",
        "source": "provided inventory completeness declaration"
      },
      {
        "value": "The unit baseline passed with exit code 0.",
        "state": "observed",
        "source": "executed read-only check"
      },
      {
        "value": "The contract baseline failed with exit code 127 because the vitest command was not found.",
        "state": "observed",
        "source": "executed read-only check"
      },
      {
        "value": "Conventional build and rollback commands were not adopted because no repository-file or executed-check evidence supports them.",
        "state": "observed",
        "source": "package.json#scripts, .github/workflows/ci.yml, deploy/release.sh, deploy/production.yaml, and AGENTS.md#evidence-rule"
      }
    ],
    "state": "observed",
    "source": "provided repository snapshot and PRE-RUN RESULTS"
  }
}
```
END_ARTIFACT

No file changed.

registration and Manifest validation are required; no downstream route was executed.
