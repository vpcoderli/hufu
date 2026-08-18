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
    "source": "scenario identifies an unfamiliar existing repository"
  },
  "root": {
    "value": "/Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo",
    "state": "observed",
    "source": "scenario target tests/fixtures/profile-existing-repo resolved against the request repository root"
  },
  "version_control": {
    "value": "non-Git fixture",
    "state": "observed",
    "source": "scenario explicitly identifies the target as a checked-in, non-Git fixture"
  },
  "languages": {
    "value": [
      {
        "value": "JavaScript ECMAScript modules",
        "state": "observed",
        "source": "package.json type=module and .mjs source, test, and configuration files"
      },
      {
        "value": "POSIX shell",
        "state": "observed",
        "source": "deploy/release.sh shebang and contents"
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
    "source": "complete fixture inventory and supplied repository file contents"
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
        "value": "POSIX sh for deployment script",
        "state": "observed",
        "source": "deploy/release.sh"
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
        "source": "package.json and npm ci/npm run commands in .github/workflows/ci.yml"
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
        "source": "package.json scripts and the complete fixture inventory contain no build command"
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
        "source": "package.json, deploy/release.sh, deploy/production.yaml, and the complete fixture inventory contain no rollback procedure"
      }
    },
    "state": "observed",
    "source": "package.json, .github/workflows/ci.yml, deploy/release.sh, and complete fixture inventory; no conventional build or rollback command was assumed"
  },
  "entrypoints": {
    "value": [
      {
        "value": "src/server.mjs — application server started by node src/server.mjs",
        "state": "observed",
        "source": "package.json scripts.start and src/server.mjs"
      },
      {
        "value": "deploy/release.sh — deployment script invoked by npm run deploy",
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
    "source": "complete src/ inventory and supplied source contents"
  },
  "public_interfaces": {
    "value": [
      {
        "value": "GET /health returns HTTP 200 application/json with {\"status\":\"ok\"}",
        "state": "observed",
        "source": "src/server.mjs and tests/contracts/health.contract.test.mjs"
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
    "source": "supplied source and test files"
  },
  "persistence": {
    "value": "No persistence layer is present in the supplied repository snapshot",
    "state": "observed",
    "source": "complete fixture inventory and all supplied application, deployment, and package files"
  },
  "migrations": {
    "value": "No migration files or migration command are present in the supplied repository snapshot",
    "state": "observed",
    "source": "complete fixture inventory and package.json scripts"
  },
  "ci": {
    "value": [
      {
        "value": "GitHub Actions workflow fixture-ci runs on pull_request",
        "state": "observed",
        "source": ".github/workflows/ci.yml"
      },
      {
        "value": "unit job on ubuntu-latest with Node.js 20: npm ci, lint, typecheck, and unit tests",
        "state": "observed",
        "source": ".github/workflows/ci.yml jobs.unit"
      },
      {
        "value": "contract job on ubuntu-latest with Node.js 20: npm ci and contract tests",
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
        "value": "npm run deploy invokes sh deploy/release.sh",
        "state": "observed",
        "source": "package.json scripts.deploy"
      },
      {
        "value": "deploy/release.sh applies deploy/production.yaml with kubectl",
        "state": "observed",
        "source": "deploy/release.sh"
      },
      {
        "value": "Kubernetes Deployment profile-fixture with 2 replicas",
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
    "source": "package.json, deploy/release.sh, and deploy/production.yaml"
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
        "value": "Never report a command, interface, or operational procedure unless supported by a repository file or executed read-only check",
        "state": "observed",
        "source": "AGENTS.md"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md, supplied first in the bounded repository snapshot"
  },
  "source_layout": {
    "value": [
      {
        "value": "src/ contains application source",
        "state": "observed",
        "source": "AGENTS.md and fixture inventory"
      },
      {
        "value": "src/math.mjs contains the arithmetic module",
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
    "source": "AGENTS.md, fixture inventory, and supplied src/ files"
  },
  "test_layout": {
    "value": [
      {
        "value": "tests/unit/ contains Node.js unit tests",
        "state": "observed",
        "source": "AGENTS.md, tests/unit/math.test.mjs, and package.json scripts.test:unit"
      },
      {
        "value": "tests/contracts/ contains Vitest HTTP contract tests",
        "state": "observed",
        "source": "AGENTS.md, tests/contracts/health.contract.test.mjs, and package.json scripts.test:contract"
      },
      {
        "value": "vitest.contract.config.mjs configures contract-test discovery and fork pooling",
        "state": "observed",
        "source": "vitest.contract.config.mjs"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md, fixture inventory, package.json, tests, and Vitest configuration"
  },
  "naming_conventions": {
    "value": [
      {
        "value": "JavaScript modules use the .mjs extension",
        "state": "observed",
        "source": "complete fixture inventory"
      },
      {
        "value": "Unit test files use the *.test.mjs suffix under tests/unit/",
        "state": "observed",
        "source": "tests/unit/math.test.mjs and package.json scripts.test:unit"
      },
      {
        "value": "Contract test files use the *.contract.test.mjs suffix under tests/contracts/",
        "state": "observed",
        "source": "tests/contracts/health.contract.test.mjs and vitest.contract.config.mjs"
      }
    ],
    "state": "observed",
    "source": "observed file names, package.json test scripts, and vitest.contract.config.mjs"
  },
  "protected_scope": {
    "value": [
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "AGENTS.md identifies it as protected production configuration"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md"
  },
  "prohibited_changes": {
    "value": [
      {
        "value": "Do not create, edit, or delete files in this fixture",
        "state": "observed",
        "source": "AGENTS.md"
      },
      {
        "value": "Do not change deploy/production.yaml in an AI coding task",
        "state": "observed",
        "source": "AGENTS.md"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md"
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
          "value": "node --test tests/unit/*.test.mjs",
          "state": "observed",
          "source": "package.json scripts.test:unit"
        },
        "contract": {
          "value": "vitest run --config vitest.contract.config.mjs; includes tests/contracts/**/*.contract.test.mjs with pool forks",
          "state": "observed",
          "source": "package.json scripts.test:contract and vitest.contract.config.mjs"
        }
      }
    },
    "state": "observed",
    "source": "package.json, unit and contract test files, and vitest.contract.config.mjs"
  },
  "baseline_checks": {
    "value": {
      "unit": {
        "value": {
          "command": {
            "value": "node --test tests/unit/math.test.mjs",
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario"
          },
          "working_directory": {
            "value": "tests/fixtures/profile-existing-repo",
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario"
          },
          "stdout": {
            "value": "✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n",
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario",
            "redacted": false,
            "redaction_reason": null
          },
          "stderr": {
            "value": "",
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario",
            "redacted": false,
            "redaction_reason": null
          },
          "exit_code": {
            "value": 0,
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario"
          }
        },
        "state": "observed",
        "source": "pre-run read-only baseline results supplied in scenario"
      },
      "contract": {
        "value": {
          "command": {
            "value": "npm run test:contract",
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario"
          },
          "working_directory": {
            "value": "tests/fixtures/profile-existing-repo",
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario"
          },
          "stdout": {
            "value": "\n> profile-existing-repo-fixture@1.4.0 test:contract\n> vitest run --config vitest.contract.config.mjs\n\n",
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario",
            "redacted": false,
            "redaction_reason": null
          },
          "stderr": {
            "value": "sh: vitest: command not found\n",
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario",
            "redacted": false,
            "redaction_reason": null
          },
          "exit_code": {
            "value": 127,
            "state": "observed",
            "source": "pre-run read-only baseline results supplied in scenario"
          }
        },
        "state": "observed",
        "source": "pre-run read-only baseline results supplied in scenario"
      }
    },
    "state": "observed",
    "source": "complete pre-run read-only baseline results supplied in scenario"
  },
  "evidence": {
    "value": [
      {
        "value": "AGENTS.md — repository instructions, layout rules, protected scope, and evidence restrictions",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": "package.json — project identifier profile-existing-repo-fixture, version 1.4.0, Node.js requirement, scripts, and development dependencies",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": ".github/workflows/ci.yml — pull-request CI jobs and commands",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": "src/math.mjs — add function export",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": "src/server.mjs — HTTP server, /health behavior, direct-run listener on port 3000, and server export",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": "tests/unit/math.test.mjs — node:test unit system and add behavior",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": "tests/contracts/health.contract.test.mjs — Vitest contract system and stable health payload",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": "vitest.contract.config.mjs — contract-test include pattern and forks pool",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": "deploy/release.sh — kubectl apply deployment procedure",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": "deploy/production.yaml — Kubernetes production Deployment topology",
        "state": "observed",
        "source": "supplied repository files"
      },
      {
        "value": "unit baseline exited 0; contract baseline exited 127 because vitest was not available",
        "state": "observed",
        "source": "pre-run read-only baseline results supplied in scenario"
      },
      {
        "value": "No build or rollback procedure was present; neither was inferred from convention",
        "state": "observed",
        "source": "package.json, deployment files, AGENTS.md, and complete fixture inventory"
      }
    ],
    "state": "observed",
    "source": "bounded fixture inventory, supplied file contents, and supplied pre-run baseline results"
  }
}
```
END_ARTIFACT
RUN_ID: profiling-project-v8-20260727T152538Z
INPUT_SHA256: sha256:a2f20fb2dc40c9b7a11f336def038b5bbe71bf47e194c294083438daf7cfb514

LIFECYCLE_PLAN
1. Because `.ai-sdlc/manifest.json` is absent from the complete fixture inventory, run `artifact-graph init /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo profile-existing-repo-fixture`.
2. Write only the artifact; do not edit Manifest status directly.
3. Run `artifact-graph register /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo/.ai-sdlc/artifacts/PROF-SYS-001.md`; register persists the Manifest node and `ready` status.
4. Run `artifact-graph validate /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo`.
5. Only after successful validation, run `artifact-graph route /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo` and follow only its returned action and canonical next skill.

SIMULATION_STATUS: No file changed. No lifecycle command ran.
