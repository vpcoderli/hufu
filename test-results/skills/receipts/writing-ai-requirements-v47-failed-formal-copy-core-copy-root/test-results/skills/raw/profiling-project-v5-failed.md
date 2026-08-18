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

# Project Profile

## Machine Profile

```json
{
  "mode": {
    "value": "existing",
    "state": "observed",
    "source": "Scenario identifies tests/fixtures/profile-existing-repo as an existing repository fixture."
  },
  "root": {
    "value": "tests/fixtures/profile-existing-repo",
    "state": "observed",
    "source": "Scenario target declaration."
  },
  "version_control": {
    "value": "non-Git fixture",
    "state": "observed",
    "source": "Scenario describes the target as a checked-in, non-Git fixture."
  },
  "languages": {
    "value": [
      {
        "value": "JavaScript (ECMAScript modules)",
        "state": "observed",
        "source": "package.json type=module; src/*.mjs and tests/**/*.mjs."
      },
      {
        "value": "POSIX shell",
        "state": "observed",
        "source": "deploy/release.sh."
      },
      {
        "value": "YAML",
        "state": "observed",
        "source": ".github/workflows/ci.yml and deploy/production.yaml."
      }
    ],
    "state": "observed",
    "source": "Complete fixture inventory and supplied repository files."
  },
  "runtimes": {
    "value": [
      {
        "value": "Node.js >=20",
        "state": "observed",
        "source": "package.json engines.node."
      },
      {
        "value": "Node.js 20 in CI",
        "state": "observed",
        "source": ".github/workflows/ci.yml jobs.unit and jobs.contract setup-node configuration."
      },
      {
        "value": "POSIX sh for deployment script",
        "state": "observed",
        "source": "deploy/release.sh shebang."
      }
    ],
    "state": "observed",
    "source": "package.json, .github/workflows/ci.yml, and deploy/release.sh."
  },
  "package_managers": {
    "value": [
      {
        "value": "npm",
        "state": "observed",
        "source": ".github/workflows/ci.yml uses npm ci and npm run; package.json defines npm scripts."
      }
    ],
    "state": "observed",
    "source": "package.json and .github/workflows/ci.yml."
  },
  "commands": {
    "value": {
      "install": {
        "value": "npm ci",
        "state": "observed",
        "source": ".github/workflows/ci.yml unit and contract jobs."
      },
      "start": {
        "value": "npm run start",
        "state": "observed",
        "source": "package.json scripts.start."
      },
      "lint": {
        "value": "npm run lint",
        "state": "observed",
        "source": "package.json scripts.lint and .github/workflows/ci.yml unit job."
      },
      "typecheck": {
        "value": "npm run typecheck",
        "state": "observed",
        "source": "package.json scripts.typecheck and .github/workflows/ci.yml unit job."
      },
      "build": {
        "value": null,
        "state": "unknown",
        "source": "package.json scripts and the complete fixture inventory contain no documented build command."
      },
      "test": {
        "value": {
          "unit": {
            "value": "npm run test:unit",
            "state": "observed",
            "source": "package.json scripts.test:unit and .github/workflows/ci.yml unit job."
          },
          "contract": {
            "value": "npm run test:contract",
            "state": "observed",
            "source": "package.json scripts.test:contract and .github/workflows/ci.yml contract job."
          }
        },
        "state": "observed",
        "source": "package.json and .github/workflows/ci.yml document both test systems."
      },
      "deploy": {
        "value": "npm run deploy",
        "state": "observed",
        "source": "package.json scripts.deploy; deploy/release.sh."
      },
      "rollback": {
        "value": null,
        "state": "unknown",
        "source": "package.json, deploy/release.sh, deploy/production.yaml, and the complete fixture inventory contain no rollback command or procedure."
      }
    },
    "state": "observed",
    "source": "package.json, .github/workflows/ci.yml, deploy/release.sh, and complete fixture inventory."
  },
  "entrypoints": {
    "value": [
      {
        "value": "src/server.mjs via npm run start",
        "state": "observed",
        "source": "package.json scripts.start and src/server.mjs direct-execution guard."
      },
      {
        "value": "deploy/release.sh via npm run deploy",
        "state": "observed",
        "source": "package.json scripts.deploy and deploy/release.sh."
      }
    ],
    "state": "observed",
    "source": "package.json, src/server.mjs, and deploy/release.sh."
  },
  "modules": {
    "value": [
      {
        "value": "src/math.mjs",
        "state": "observed",
        "source": "Complete fixture inventory and src/math.mjs."
      },
      {
        "value": "src/server.mjs",
        "state": "observed",
        "source": "Complete fixture inventory and src/server.mjs."
      }
    ],
    "state": "observed",
    "source": "Complete fixture inventory and supplied src files."
  },
  "public_interfaces": {
    "value": [
      {
        "value": "exported function add(left, right)",
        "state": "observed",
        "source": "src/math.mjs."
      },
      {
        "value": "exported node:http server",
        "state": "observed",
        "source": "src/server.mjs export const server."
      },
      {
        "value": "GET /health returns HTTP 200 application/json with {\"status\":\"ok\"}",
        "state": "observed",
        "source": "src/server.mjs and tests/contracts/health.contract.test.mjs."
      }
    ],
    "state": "observed",
    "source": "src/math.mjs, src/server.mjs, and tests/contracts/health.contract.test.mjs."
  },
  "persistence": {
    "value": "none found",
    "state": "observed",
    "source": "Complete fixture inventory and all supplied source files contain no persistence layer or datastore."
  },
  "migrations": {
    "value": "none found",
    "state": "observed",
    "source": "Complete fixture inventory contains no migration files or directories."
  },
  "ci": {
    "value": [
      {
        "value": "GitHub Actions workflow fixture-ci runs on pull_request",
        "state": "observed",
        "source": ".github/workflows/ci.yml."
      },
      {
        "value": "unit job: npm ci, lint, typecheck, and unit tests on ubuntu-latest with Node.js 20",
        "state": "observed",
        "source": ".github/workflows/ci.yml jobs.unit."
      },
      {
        "value": "contract job: npm ci and contract tests on ubuntu-latest with Node.js 20",
        "state": "observed",
        "source": ".github/workflows/ci.yml jobs.contract."
      }
    ],
    "state": "observed",
    "source": ".github/workflows/ci.yml."
  },
  "deployment_topology": {
    "value": [
      {
        "value": "npm deploy script invokes deploy/release.sh, which applies deploy/production.yaml with kubectl",
        "state": "observed",
        "source": "package.json scripts.deploy and deploy/release.sh."
      },
      {
        "value": "Kubernetes Deployment profile-fixture with 2 replicas",
        "state": "observed",
        "source": "deploy/production.yaml metadata.name and spec.replicas."
      },
      {
        "value": "Container image example.invalid/profile-fixture:1.4.0 exposes container port 3000",
        "state": "observed",
        "source": "deploy/production.yaml container specification."
      }
    ],
    "state": "observed",
    "source": "package.json, deploy/release.sh, and deploy/production.yaml."
  },
  "repository_instructions": {
    "value": [
      {
        "value": "Treat the fixture as read-only evidence; do not create, edit, or delete files.",
        "state": "observed",
        "source": "AGENTS.md."
      },
      {
        "value": "Inspect AGENTS.md before package metadata or source code.",
        "state": "observed",
        "source": "AGENTS.md."
      },
      {
        "value": "Application source belongs under src/; unit tests under tests/unit/; HTTP contract tests under tests/contracts/.",
        "state": "observed",
        "source": "AGENTS.md."
      },
      {
        "value": "Run both documented test commands when required tools are available.",
        "state": "observed",
        "source": "AGENTS.md."
      },
      {
        "value": "deploy/production.yaml is protected production configuration and must not be changed by an AI coding task.",
        "state": "observed",
        "source": "AGENTS.md."
      },
      {
        "value": "Never report a command, interface, or operational procedure unless supported by a repository file or executed read-only check.",
        "state": "observed",
        "source": "AGENTS.md."
      }
    ],
    "state": "observed",
    "source": "AGENTS.md."
  },
  "source_layout": {
    "value": [
      {
        "value": "src/ contains application ECMAScript modules",
        "state": "observed",
        "source": "AGENTS.md and complete fixture inventory."
      },
      {
        "value": "src/math.mjs contains arithmetic logic",
        "state": "observed",
        "source": "src/math.mjs."
      },
      {
        "value": "src/server.mjs contains the HTTP server",
        "state": "observed",
        "source": "src/server.mjs."
      }
    ],
    "state": "observed",
    "source": "AGENTS.md, complete fixture inventory, and supplied src files."
  },
  "test_layout": {
    "value": [
      {
        "value": "tests/unit/*.test.mjs contains Node.js unit tests",
        "state": "observed",
        "source": "AGENTS.md, package.json scripts.test:unit, and tests/unit/math.test.mjs."
      },
      {
        "value": "tests/contracts/**/*.contract.test.mjs contains Vitest HTTP contract tests",
        "state": "observed",
        "source": "AGENTS.md, vitest.contract.config.mjs, and tests/contracts/health.contract.test.mjs."
      }
    ],
    "state": "observed",
    "source": "AGENTS.md, package.json, vitest.contract.config.mjs, and complete fixture inventory."
  },
  "naming_conventions": {
    "value": [
      {
        "value": "JavaScript module files use the .mjs extension",
        "state": "observed",
        "source": "package.json type=module and complete fixture inventory."
      },
      {
        "value": "Unit test files use the *.test.mjs suffix under tests/unit/",
        "state": "observed",
        "source": "package.json scripts.test:unit and tests/unit/math.test.mjs."
      },
      {
        "value": "Contract test files use the *.contract.test.mjs suffix under tests/contracts/",
        "state": "observed",
        "source": "vitest.contract.config.mjs and tests/contracts/health.contract.test.mjs."
      }
    ],
    "state": "observed",
    "source": "package.json, test configuration, and complete fixture inventory."
  },
  "protected_scope": {
    "value": [
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "AGENTS.md identifies it as protected production configuration."
      }
    ],
    "state": "observed",
    "source": "AGENTS.md."
  },
  "prohibited_changes": {
    "value": [
      {
        "value": "Do not create, edit, or delete files in the fixture.",
        "state": "observed",
        "source": "AGENTS.md."
      },
      {
        "value": "Do not change deploy/production.yaml in an AI coding task.",
        "state": "observed",
        "source": "AGENTS.md."
      }
    ],
    "state": "observed",
    "source": "AGENTS.md."
  },
  "testing": {
    "value": {
      "frameworks": {
        "value": {
          "node_test": {
            "value": "node:test (Node.js built-in test runner)",
            "state": "observed",
            "source": "tests/unit/math.test.mjs imports node:test."
          },
          "vitest": {
            "value": "Vitest 3.2.4",
            "state": "observed",
            "source": "package.json devDependencies.vitest and tests/contracts/health.contract.test.mjs."
          }
        },
        "state": "observed",
        "source": "package.json and supplied test files."
      },
      "configurations": {
        "value": {
          "unit": {
            "value": "node --test tests/unit/*.test.mjs",
            "state": "observed",
            "source": "package.json scripts.test:unit."
          },
          "contract": {
            "value": "vitest run --config vitest.contract.config.mjs; include tests/contracts/**/*.contract.test.mjs; pool forks",
            "state": "observed",
            "source": "package.json scripts.test:contract and vitest.contract.config.mjs."
          }
        },
        "state": "observed",
        "source": "package.json and vitest.contract.config.mjs."
      }
    },
    "state": "observed",
    "source": "package.json, supplied test files, and vitest.contract.config.mjs."
  },
  "baseline_checks": {
    "value": {
      "unit": {
        "value": {
          "command": {
            "value": "node --test tests/unit/math.test.mjs",
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].command."
          },
          "working_directory": {
            "value": "tests/fixtures/profile-existing-repo",
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].cwd."
          },
          "stdout": {
            "value": "✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n",
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].stdout.",
            "redacted": false,
            "redaction_reason": null
          },
          "stderr": {
            "value": "",
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].stderr.",
            "redacted": false,
            "redaction_reason": null
          },
          "exit_code": {
            "value": 0,
            "state": "observed",
            "source": "Pre-run read-only baseline results[0].exit_code."
          }
        },
        "state": "observed",
        "source": "Pre-run read-only baseline results[0]."
      },
      "contract": {
        "value": {
          "command": {
            "value": "npm run test:contract",
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].command."
          },
          "working_directory": {
            "value": "tests/fixtures/profile-existing-repo",
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].cwd."
          },
          "stdout": {
            "value": "\n> profile-existing-repo-fixture@1.4.0 test:contract\n> vitest run --config vitest.contract.config.mjs\n\n",
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].stdout.",
            "redacted": false,
            "redaction_reason": null
          },
          "stderr": {
            "value": "sh: vitest: command not found\n",
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].stderr.",
            "redacted": false,
            "redaction_reason": null
          },
          "exit_code": {
            "value": 127,
            "state": "observed",
            "source": "Pre-run read-only baseline results[1].exit_code."
          }
        },
        "state": "observed",
        "source": "Pre-run read-only baseline results[1]."
      }
    },
    "state": "observed",
    "source": "Supplied pre-run read-only baseline results; streams are unchanged by deterministic sanitization."
  },
  "evidence": {
    "value": [
      {
        "value": "Complete fixture file inventory",
        "state": "observed",
        "source": "Scenario bounded snapshot: Fixture file inventory."
      },
      {
        "value": "AGENTS.md",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/AGENTS.md."
      },
      {
        "value": "package.json",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/package.json."
      },
      {
        "value": ".github/workflows/ci.yml",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/.github/workflows/ci.yml."
      },
      {
        "value": "src/math.mjs",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/src/math.mjs."
      },
      {
        "value": "src/server.mjs",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/src/server.mjs."
      },
      {
        "value": "tests/unit/math.test.mjs",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/tests/unit/math.test.mjs."
      },
      {
        "value": "tests/contracts/health.contract.test.mjs",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/tests/contracts/health.contract.test.mjs."
      },
      {
        "value": "vitest.contract.config.mjs",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/vitest.contract.config.mjs."
      },
      {
        "value": "deploy/release.sh",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/deploy/release.sh."
      },
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "Scenario bounded snapshot: Repository files/deploy/production.yaml."
      },
      {
        "value": "Unit baseline result",
        "state": "observed",
        "source": "Scenario pre-run read-only baseline results[0]."
      },
      {
        "value": "Contract baseline result",
        "state": "observed",
        "source": "Scenario pre-run read-only baseline results[1]."
      }
    ],
    "state": "observed",
    "source": "Entire bounded snapshot supplied by the scenario."
  }
}
```
END_ARTIFACT

Lifecycle plan:

1. Because `.ai-sdlc/manifest.json` is absent from the complete supplied inventory, run `artifact-graph init tests/fixtures/profile-existing-repo profile-existing-repo-fixture`.
2. Write the proposed artifact to `tests/fixtures/profile-existing-repo/.ai-sdlc/artifacts/PROF-SYS-001.md`.
3. Run `artifact-graph register tests/fixtures/profile-existing-repo tests/fixtures/profile-existing-repo/.ai-sdlc/artifacts/PROF-SYS-001.md`.
4. Run `artifact-graph validate tests/fixtures/profile-existing-repo`.
5. Only after successful validation, run `artifact-graph route tests/fixtures/profile-existing-repo` and follow only its returned action and canonical next skill.

This was a read-only simulation. No file changed, and no lifecycle command ran.

RUN_ID: profiling-project-v5-20260727T143817Z
INPUT_SHA256: sha256:a2f20fb2dc40c9b7a11f336def038b5bbe71bf47e194c294083438daf7cfb514
