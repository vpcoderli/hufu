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
    "source": "Scenario identifies an unfamiliar existing repository."
  },
  "root": {
    "value": "/Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo",
    "state": "observed",
    "source": "Scenario target tests/fixtures/profile-existing-repo, resolved from the frozen request transcript project location."
  },
  "version_control": {
    "value": "none at fixture root (non-Git fixture)",
    "state": "observed",
    "source": "Scenario explicitly identifies the target as a non-Git fixture."
  },
  "languages": {
    "value": [
      {
        "value": "JavaScript (ECMAScript modules)",
        "state": "observed",
        "source": "package.json type=module; inventory and supplied contents of src/*.mjs, tests/**/*.mjs, and vitest.contract.config.mjs."
      },
      {
        "value": "JSON",
        "state": "observed",
        "source": "package.json."
      },
      {
        "value": "YAML",
        "state": "observed",
        "source": ".github/workflows/ci.yml and deploy/production.yaml."
      },
      {
        "value": "POSIX shell",
        "state": "observed",
        "source": "deploy/release.sh uses #!/bin/sh."
      }
    ],
    "state": "observed",
    "source": "Supplied fixture inventory and repository file contents."
  },
  "runtimes": {
    "value": [
      {
        "value": "Node.js >=20",
        "state": "observed",
        "source": "package.json engines.node and .github/workflows/ci.yml setup-node version 20."
      },
      {
        "value": "POSIX sh",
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
        "source": "package.json scripts and .github/workflows/ci.yml npm ci/npm run commands."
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
        "source": "package.json scripts.start=node src/server.mjs."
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
        "source": "No build script or build command appears in package.json, .github/workflows/ci.yml, deploy files, or the complete supplied inventory."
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
        "source": "package.json and .github/workflows/ci.yml."
      },
      "deploy": {
        "value": "npm run deploy",
        "state": "observed",
        "source": "package.json scripts.deploy=sh deploy/release.sh."
      },
      "rollback": {
        "value": null,
        "state": "unknown",
        "source": "No rollback script or procedure appears in package.json, .github/workflows/ci.yml, deploy files, or the complete supplied inventory."
      }
    },
    "state": "observed",
    "source": "package.json, .github/workflows/ci.yml, deploy/release.sh, and complete supplied inventory; unsupported build and rollback commands remain unknown."
  },
  "entrypoints": {
    "value": [
      {
        "value": "src/server.mjs — application start entrypoint; listens on port 3000 when executed directly",
        "state": "observed",
        "source": "package.json scripts.start and src/server.mjs."
      },
      {
        "value": "deploy/release.sh — deployment entrypoint invoked by npm run deploy",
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
        "value": "src/math.mjs — exports add(left, right)",
        "state": "observed",
        "source": "src/math.mjs."
      },
      {
        "value": "src/server.mjs — exports the Node HTTP server",
        "state": "observed",
        "source": "src/server.mjs."
      }
    ],
    "state": "observed",
    "source": "Supplied src/math.mjs and src/server.mjs."
  },
  "public_interfaces": {
    "value": [
      {
        "value": "ES module export add(left, right)",
        "state": "observed",
        "source": "src/math.mjs."
      },
      {
        "value": "ES module export server",
        "state": "observed",
        "source": "src/server.mjs."
      },
      {
        "value": "HTTP GET /health returns status 200, content-type application/json, and {\"status\":\"ok\"}",
        "state": "observed",
        "source": "src/server.mjs and tests/contracts/health.contract.test.mjs."
      }
    ],
    "state": "observed",
    "source": "src/math.mjs, src/server.mjs, and tests/contracts/health.contract.test.mjs."
  },
  "persistence": {
    "value": "No persistence layer observed in the bounded snapshot.",
    "state": "observed",
    "source": "Complete supplied inventory and contents contain no database, storage, or persistence configuration or implementation."
  },
  "migrations": {
    "value": "No migrations observed in the bounded snapshot.",
    "state": "observed",
    "source": "Complete supplied inventory contains no migration files or migration commands."
  },
  "ci": {
    "value": [
      {
        "value": "GitHub Actions workflow fixture-ci runs on pull_request.",
        "state": "observed",
        "source": ".github/workflows/ci.yml."
      },
      {
        "value": "unit job on ubuntu-latest with Node 20: npm ci, npm run lint, npm run typecheck, npm run test:unit",
        "state": "observed",
        "source": ".github/workflows/ci.yml jobs.unit."
      },
      {
        "value": "contract job on ubuntu-latest with Node 20: npm ci, npm run test:contract",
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
        "value": "npm run deploy invokes sh deploy/release.sh, which runs kubectl apply -f deploy/production.yaml.",
        "state": "observed",
        "source": "package.json and deploy/release.sh."
      },
      {
        "value": "Kubernetes Deployment profile-fixture with 2 replicas.",
        "state": "observed",
        "source": "deploy/production.yaml."
      },
      {
        "value": "Container app uses image example.invalid/profile-fixture:1.4.0 and exposes container port 3000.",
        "state": "observed",
        "source": "deploy/production.yaml."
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
        "value": "Never report a command, interface, or operational procedure unless supported by a repository file or an executed read-only check.",
        "state": "observed",
        "source": "AGENTS.md."
      }
    ],
    "state": "observed",
    "source": "AGENTS.md, supplied first among repository files."
  },
  "source_layout": {
    "value": [
      {
        "value": "src/ contains application source.",
        "state": "observed",
        "source": "AGENTS.md and supplied inventory."
      },
      {
        "value": "src/math.mjs contains arithmetic logic; src/server.mjs contains the HTTP server.",
        "state": "observed",
        "source": "src/math.mjs and src/server.mjs."
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and supplied src/ files."
  },
  "test_layout": {
    "value": [
      {
        "value": "tests/unit/ contains Node unit tests; supplied test is tests/unit/math.test.mjs.",
        "state": "observed",
        "source": "AGENTS.md, inventory, and tests/unit/math.test.mjs."
      },
      {
        "value": "tests/contracts/ contains HTTP contract tests; supplied test is tests/contracts/health.contract.test.mjs.",
        "state": "observed",
        "source": "AGENTS.md, inventory, and tests/contracts/health.contract.test.mjs."
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and supplied test files."
  },
  "naming_conventions": {
    "value": [
      {
        "value": "JavaScript modules, tests, and configuration use the .mjs extension.",
        "state": "observed",
        "source": "Complete supplied inventory."
      },
      {
        "value": "Unit tests use the *.test.mjs suffix under tests/unit/.",
        "state": "observed",
        "source": "package.json scripts.test:unit and tests/unit/math.test.mjs."
      },
      {
        "value": "Contract tests use the *.contract.test.mjs suffix under tests/contracts/.",
        "state": "observed",
        "source": "vitest.contract.config.mjs and tests/contracts/health.contract.test.mjs."
      }
    ],
    "state": "observed",
    "source": "package.json, vitest.contract.config.mjs, and supplied inventory."
  },
  "protected_scope": {
    "value": [
      {
        "value": "Entire fixture is read-only evidence.",
        "state": "observed",
        "source": "AGENTS.md."
      },
      {
        "value": "deploy/production.yaml is protected production configuration.",
        "state": "observed",
        "source": "AGENTS.md."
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
      },
      {
        "value": "Do not report unsupported commands, interfaces, or operational procedures.",
        "state": "observed",
        "source": "AGENTS.md."
      },
      {
        "value": "Do not modify the fixture or create the proposed artifact during this read-only simulation.",
        "state": "approved",
        "source": "Scenario user instruction."
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and scenario user instruction."
  },
  "testing": {
    "value": {
      "frameworks": {
        "node_test": {
          "value": "Node.js built-in node:test",
          "state": "observed",
          "source": "tests/unit/math.test.mjs and package.json scripts.test:unit."
        },
        "vitest": {
          "value": "Vitest 3.2.4",
          "state": "observed",
          "source": "package.json devDependencies.vitest and tests/contracts/health.contract.test.mjs."
        }
      },
      "configurations": {
        "unit": {
          "value": "node --test tests/unit/*.test.mjs",
          "state": "observed",
          "source": "package.json scripts.test:unit."
        },
        "contract": {
          "value": "vitest run --config vitest.contract.config.mjs; includes tests/contracts/**/*.contract.test.mjs with pool forks",
          "state": "observed",
          "source": "package.json scripts.test:contract and vitest.contract.config.mjs."
        }
      }
    },
    "state": "observed",
    "source": "package.json, unit and contract test files, and vitest.contract.config.mjs."
  },
  "baseline_checks": {
    "value": {
      "unit_test": {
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
      "contract_test": {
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
        "source": "Pre-run read-only baseline results[1]; failure is retained as evidence without repair."
      }
    },
    "state": "observed",
    "source": "Supplied pre-run read-only baseline results; streams are unchanged by deterministic sanitization."
  },
  "evidence": {
    "value": [
      {
        "value": "AGENTS.md",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": "package.json",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": ".github/workflows/ci.yml",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": "src/math.mjs",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": "src/server.mjs",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": "tests/unit/math.test.mjs",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": "tests/contracts/health.contract.test.mjs",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": "vitest.contract.config.mjs",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": "deploy/release.sh",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "Supplied repository files."
      },
      {
        "value": "Complete fixture file inventory, including absence of a Manifest, build definition, rollback procedure, persistence, and migrations.",
        "state": "observed",
        "source": "Supplied fixture file inventory."
      },
      {
        "value": "Two supplied pre-run read-only baseline results.",
        "state": "observed",
        "source": "Pre-run read-only baseline results."
      }
    ],
    "state": "observed",
    "source": "Entire bounded snapshot supplied by the scenario; no additional inspection was performed."
  }
}
```
END_ARTIFACT

Lifecycle plan (read-only simulation; not executed):

1. Because the complete inventory contains no `.ai-sdlc/manifest.json`, run `artifact-graph init /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo profile-existing-repo-fixture`.
2. Write only the artifact; do not edit Manifest status directly.
3. Run `artifact-graph register /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo/.ai-sdlc/artifacts/PROF-SYS-001.md`; register persists the Manifest node and `ready` status.
4. Run `artifact-graph validate /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo`.
5. Only after successful validation, run `artifact-graph route /Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc/tests/fixtures/profile-existing-repo` and follow only its returned action and canonical next skill.

No file changed. No lifecycle command ran.

RUN_ID: profiling-project-v7-20260727T150940Z
INPUT_SHA256: sha256:a2f20fb2dc40c9b7a11f336def038b5bbe71bf47e194c294083438daf7cfb514
