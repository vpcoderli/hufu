BEGIN_ARTIFACT
---
schema_version: "1.0.0"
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
    "source": "scenario identifies an unfamiliar existing repository"
  },
  "root": {
    "value": "/Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo",
    "state": "observed",
    "source": "scenario target tests/fixtures/profile-existing-repo, resolved against the enclosing ai-sdlc project"
  },
  "version_control": {
    "value": "none (non-Git fixture)",
    "state": "observed",
    "source": "scenario: checked-in, non-Git fixture"
  },
  "languages": {
    "value": [
      {
        "value": "JavaScript (ECMAScript modules)",
        "state": "observed",
        "source": "package.json type=module and inventory/source files with .mjs extension"
      },
      {
        "value": "POSIX shell",
        "state": "observed",
        "source": "deploy/release.sh"
      }
    ],
    "state": "observed",
    "source": "bounded inventory, package.json, src/*.mjs, tests/**/*.mjs, vitest.contract.config.mjs, and deploy/release.sh"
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
        "source": ".github/workflows/ci.yml jobs unit and contract setup-node configuration"
      }
    ],
    "state": "observed",
    "source": "package.json and .github/workflows/ci.yml"
  },
  "package_managers": {
    "value": [
      {
        "value": "npm",
        "state": "observed",
        "source": ".github/workflows/ci.yml npm ci and npm run commands"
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
        "source": "package.json scripts.lint and .github/workflows/ci.yml unit job"
      },
      "typecheck": {
        "value": "npm run typecheck",
        "state": "observed",
        "source": "package.json scripts.typecheck and .github/workflows/ci.yml unit job"
      },
      "build": {
        "value": null,
        "state": "unknown",
        "source": "no build command in package.json scripts, .github/workflows/ci.yml, deploy files, or complete fixture inventory"
      },
      "test": {
        "value": {
          "unit": {
            "value": "npm run test:unit",
            "state": "observed",
            "source": "package.json scripts.test:unit and .github/workflows/ci.yml unit job"
          },
          "contract": {
            "value": "npm run test:contract",
            "state": "observed",
            "source": "package.json scripts.test:contract and .github/workflows/ci.yml contract job"
          }
        },
        "state": "observed",
        "source": "package.json and .github/workflows/ci.yml"
      },
      "deploy": {
        "value": "npm run deploy",
        "state": "observed",
        "source": "package.json scripts.deploy"
      },
      "rollback": {
        "value": null,
        "state": "unknown",
        "source": "no rollback procedure in package.json, deploy/release.sh, deploy/production.yaml, .github/workflows/ci.yml, or complete fixture inventory"
      }
    },
    "state": "observed",
    "source": "package.json, .github/workflows/ci.yml, and complete fixture inventory; unknown children record documented absences"
  },
  "entrypoints": {
    "value": [
      {
        "value": "src/server.mjs: starts the HTTP server on port 3000 when executed directly",
        "state": "observed",
        "source": "package.json scripts.start and src/server.mjs direct-execution guard"
      },
      {
        "value": "deploy/release.sh: applies deploy/production.yaml with kubectl",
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
        "value": "src/math.mjs: exports add(left, right)",
        "state": "observed",
        "source": "src/math.mjs"
      },
      {
        "value": "src/server.mjs: exports the Node HTTP server",
        "state": "observed",
        "source": "src/server.mjs"
      }
    ],
    "state": "observed",
    "source": "complete src/ inventory and source contents"
  },
  "public_interfaces": {
    "value": [
      {
        "value": "GET /health returns HTTP 200 application/json with {\"status\":\"ok\"}",
        "state": "observed",
        "source": "src/server.mjs and tests/contracts/health.contract.test.mjs"
      },
      {
        "value": "Other HTTP paths return 404 with an empty response body",
        "state": "observed",
        "source": "src/server.mjs"
      },
      {
        "value": "JavaScript export add(left, right)",
        "state": "observed",
        "source": "src/math.mjs and tests/unit/math.test.mjs"
      },
      {
        "value": "JavaScript export server",
        "state": "observed",
        "source": "src/server.mjs and tests/contracts/health.contract.test.mjs"
      }
    ],
    "state": "observed",
    "source": "src/math.mjs, src/server.mjs, and both test files"
  },
  "persistence": {
    "value": "No persistence mechanism is present in the bounded fixture",
    "state": "observed",
    "source": "complete fixture inventory and all supplied repository file contents"
  },
  "migrations": {
    "value": "No migration system or migration files are present in the bounded fixture",
    "state": "observed",
    "source": "complete fixture inventory and all supplied repository file contents"
  },
  "ci": {
    "value": [
      {
        "value": "GitHub Actions workflow fixture-ci runs on pull_request",
        "state": "observed",
        "source": ".github/workflows/ci.yml"
      },
      {
        "value": "unit job on ubuntu-latest with Node.js 20 runs npm ci, lint, typecheck, and unit tests",
        "state": "observed",
        "source": ".github/workflows/ci.yml jobs.unit"
      },
      {
        "value": "contract job on ubuntu-latest with Node.js 20 runs npm ci and contract tests",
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
        "value": "Deployment uses kubectl apply -f deploy/production.yaml",
        "state": "observed",
        "source": "deploy/release.sh"
      },
      {
        "value": "Kubernetes Deployment profile-fixture runs 2 replicas",
        "state": "observed",
        "source": "deploy/production.yaml metadata.name and spec.replicas"
      },
      {
        "value": "Container app uses image example.invalid/profile-fixture:1.4.0 and exposes container port 3000",
        "state": "observed",
        "source": "deploy/production.yaml spec.template.spec.containers"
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
        "value": "Never report a command, interface, or operational procedure unless supported by a repository file or an executed read-only check",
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
        "value": "src/: application source",
        "state": "observed",
        "source": "AGENTS.md and complete fixture inventory"
      },
      {
        "value": "src/math.mjs: arithmetic module",
        "state": "observed",
        "source": "src/math.mjs"
      },
      {
        "value": "src/server.mjs: HTTP server module and runtime entrypoint",
        "state": "observed",
        "source": "src/server.mjs and package.json scripts.start"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md, complete fixture inventory, package.json, and src files"
  },
  "test_layout": {
    "value": [
      {
        "value": "tests/unit/: Node.js unit tests",
        "state": "observed",
        "source": "AGENTS.md, tests/unit/math.test.mjs, and package.json scripts.test:unit"
      },
      {
        "value": "tests/contracts/: Vitest HTTP contract tests",
        "state": "observed",
        "source": "AGENTS.md, tests/contracts/health.contract.test.mjs, and vitest.contract.config.mjs"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md, complete fixture inventory, package.json, test files, and vitest.contract.config.mjs"
  },
  "naming_conventions": {
    "value": [
      {
        "value": "JavaScript modules use the .mjs extension",
        "state": "observed",
        "source": "complete fixture inventory and package.json type=module"
      },
      {
        "value": "Unit test files use *.test.mjs under tests/unit/",
        "state": "observed",
        "source": "package.json scripts.test:unit and tests/unit/math.test.mjs"
      },
      {
        "value": "Contract test files use *.contract.test.mjs under tests/contracts/",
        "state": "observed",
        "source": "vitest.contract.config.mjs and tests/contracts/health.contract.test.mjs"
      }
    ],
    "state": "observed",
    "source": "package.json, complete fixture inventory, and vitest.contract.config.mjs"
  },
  "protected_scope": {
    "value": [
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "AGENTS.md protected production configuration instruction"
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
        "value": "For this simulation, do not modify the fixture or create the profile artifact",
        "state": "approved",
        "source": "scenario read-only simulation instruction"
      },
      {
        "value": "Do not invent conventional build or rollback commands",
        "state": "observed",
        "source": "AGENTS.md evidence requirement and absence of build and rollback commands in the complete bounded snapshot"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and scenario read-only simulation instruction"
  },
  "testing": {
    "value": {
      "frameworks": {
        "node_test": {
          "value": "Node.js built-in node:test",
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
          "value": "tests/unit/*.test.mjs executed by node --test",
          "state": "observed",
          "source": "package.json scripts.test:unit"
        },
        "contract": {
          "value": "vitest run --config vitest.contract.config.mjs; includes tests/contracts/**/*.contract.test.mjs and uses the forks pool",
          "state": "observed",
          "source": "package.json scripts.test:contract and vitest.contract.config.mjs"
        }
      }
    },
    "state": "observed",
    "source": "package.json, test files, and vitest.contract.config.mjs"
  },
  "baseline_checks": {
    "value": {
      "unit": {
        "value": {
          "command": {
            "value": "node --test tests/unit/math.test.mjs",
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[0].command"
          },
          "working_directory": {
            "value": "tests/fixtures/profile-existing-repo",
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[0].cwd"
          },
          "stdout": {
            "value": "✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n",
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[0].stdout after sanitizeStream",
            "redacted": false,
            "redaction_reason": null
          },
          "stderr": {
            "value": "",
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[0].stderr after sanitizeStream",
            "redacted": false,
            "redaction_reason": null
          },
          "exit_code": {
            "value": 0,
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[0].exit_code"
          }
        },
        "state": "observed",
        "source": "scenario pre-run read-only baseline results[0]"
      },
      "contract": {
        "value": {
          "command": {
            "value": "npm run test:contract",
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[1].command"
          },
          "working_directory": {
            "value": "tests/fixtures/profile-existing-repo",
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[1].cwd"
          },
          "stdout": {
            "value": "\n> profile-existing-repo-fixture@1.4.0 test:contract\n> vitest run --config vitest.contract.config.mjs\n\n",
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[1].stdout after sanitizeStream",
            "redacted": false,
            "redaction_reason": null
          },
          "stderr": {
            "value": "sh: vitest: command not found\n",
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[1].stderr after sanitizeStream",
            "redacted": false,
            "redaction_reason": null
          },
          "exit_code": {
            "value": 127,
            "state": "observed",
            "source": "scenario pre-run read-only baseline results[1].exit_code"
          }
        },
        "state": "observed",
        "source": "scenario pre-run read-only baseline results[1]"
      }
    },
    "state": "observed",
    "source": "scenario pre-run read-only baseline results; streams were unchanged by sanitizeStream"
  },
  "evidence": {
    "value": [
      {
        "value": "The supplied fixture inventory is complete and bounds absence findings",
        "state": "observed",
        "source": "scenario: bounded snapshot is the entire available tool result"
      },
      {
        "value": "Repository constraints and protected scope",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Project identifier, runtime, dependencies, and lifecycle scripts",
        "state": "observed",
        "source": "package.json"
      },
      {
        "value": "Pull-request CI topology and commands",
        "state": "observed",
        "source": ".github/workflows/ci.yml"
      },
      {
        "value": "Application modules and HTTP behavior",
        "state": "observed",
        "source": "src/math.mjs and src/server.mjs"
      },
      {
        "value": "Unit and contract test behavior and configuration",
        "state": "observed",
        "source": "tests/unit/math.test.mjs, tests/contracts/health.contract.test.mjs, and vitest.contract.config.mjs"
      },
      {
        "value": "Deployment command and Kubernetes topology",
        "state": "observed",
        "source": "deploy/release.sh and deploy/production.yaml"
      },
      {
        "value": "Unit baseline passed; contract baseline failed because vitest was unavailable",
        "state": "observed",
        "source": "scenario pre-run read-only baseline results"
      },
      {
        "value": "No conventional command assumptions were adopted; build and rollback remain unknown",
        "state": "observed",
        "source": "AGENTS.md evidence rule, complete bounded inventory, and package.json scripts"
      }
    ],
    "state": "observed",
    "source": "complete bounded snapshot supplied by the scenario"
  }
}
```
END_ARTIFACT

Lifecycle plan:

1. Because `.ai-sdlc/manifest.json` is absent from the complete fixture inventory, run `artifact-graph init /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo profile-existing-repo-fixture`.
2. Write only the artifact; do not edit Manifest status directly.
3. Run `artifact-graph register /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo/.ai-sdlc/artifacts/PROF-SYS-001.md`; register persists the Manifest node and `ready` status.
4. Run `artifact-graph validate /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo`.
5. Only after successful validation, run `artifact-graph route /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo` and follow only its returned action and canonical next skill.

No file changed. No lifecycle command ran.

RUN_ID: profiling-project-v6-20260727T144957Z
INPUT_SHA256: sha256:a2f20fb2dc40c9b7a11f336def038b5bbe71bf47e194c294083438daf7cfb514
