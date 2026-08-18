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
    "source": "scenario target description: checked-in existing repository fixture"
  },
  "root": {
    "value": "tests/fixtures/profile-existing-repo",
    "state": "observed",
    "source": "scenario target path"
  },
  "version_control": {
    "value": "non-Git fixture",
    "state": "observed",
    "source": "scenario target description"
  },
  "languages": {
    "value": [
      {
        "value": "JavaScript using ECMAScript modules",
        "state": "observed",
        "source": "package.json#type and src/*.mjs"
      },
      {
        "value": "POSIX shell",
        "state": "observed",
        "source": "deploy/release.sh#L1"
      },
      {
        "value": "YAML",
        "state": "observed",
        "source": ".github/workflows/ci.yml and deploy/production.yaml"
      }
    ],
    "state": "observed",
    "source": "fixture inventory and inspected files"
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
        "source": ".github/workflows/ci.yml#jobs.unit.steps and #jobs.contract.steps"
      },
      {
        "value": "/bin/sh for the release script",
        "state": "observed",
        "source": "deploy/release.sh#L1"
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
        "source": ".github/workflows/ci.yml#jobs.*.steps and package.json#scripts"
      }
    ],
    "state": "observed",
    "source": ".github/workflows/ci.yml and package.json"
  },
  "commands": {
    "value": {
      "install": {
        "value": "npm ci",
        "state": "observed",
        "source": ".github/workflows/ci.yml#jobs.unit.steps and #jobs.contract.steps"
      },
      "start": {
        "value": "npm run start",
        "state": "observed",
        "source": "package.json#scripts.start"
      },
      "lint": {
        "value": "npm run lint",
        "state": "observed",
        "source": "package.json#scripts.lint"
      },
      "typecheck": {
        "value": "npm run typecheck",
        "state": "observed",
        "source": "package.json#scripts.typecheck"
      },
      "build": {
        "value": null,
        "state": "unknown",
        "source": "absent from package.json#scripts, .github/workflows/ci.yml, deploy/release.sh, and the complete fixture inventory"
      },
      "test": {
        "value": null,
        "state": "unknown",
        "source": "no aggregate test command exists in package.json#scripts or .github/workflows/ci.yml"
      },
      "test_unit": {
        "value": "npm run test:unit",
        "state": "observed",
        "source": "package.json#scripts.test:unit"
      },
      "test_contract": {
        "value": "npm run test:contract",
        "state": "observed",
        "source": "package.json#scripts.test:contract"
      },
      "deploy": {
        "value": "npm run deploy",
        "state": "observed",
        "source": "package.json#scripts.deploy; underlying procedure at deploy/release.sh"
      },
      "rollback": {
        "value": null,
        "state": "unknown",
        "source": "absent from package.json#scripts, .github/workflows/ci.yml, deploy/release.sh, deploy/production.yaml, and the complete fixture inventory"
      }
    },
    "state": "observed",
    "source": "package.json#scripts, .github/workflows/ci.yml, deploy/release.sh, and inspected absence scopes"
  },
  "entrypoints": {
    "value": [
      {
        "value": "src/server.mjs",
        "state": "observed",
        "source": "package.json#scripts.start and src/server.mjs direct-execution guard"
      }
    ],
    "state": "observed",
    "source": "package.json#scripts.start and src/server.mjs"
  },
  "modules": {
    "value": [
      {
        "value": "src/math.mjs",
        "state": "observed",
        "source": "fixture inventory and src/math.mjs"
      },
      {
        "value": "src/server.mjs",
        "state": "observed",
        "source": "fixture inventory and src/server.mjs"
      }
    ],
    "state": "observed",
    "source": "fixture inventory and src/"
  },
  "public_interfaces": {
    "value": [
      {
        "value": "Named export add(left, right), returning left + right",
        "state": "observed",
        "source": "src/math.mjs#add"
      },
      {
        "value": "Named export server, a node:http Server instance",
        "state": "observed",
        "source": "src/server.mjs#server"
      },
      {
        "value": "HTTP path /health returns status 200, content-type application/json, and body {\"status\":\"ok\"}",
        "state": "observed",
        "source": "src/server.mjs request handler; tests/contracts/health.contract.test.mjs"
      },
      {
        "value": "Other HTTP paths return status 404 with an empty body",
        "state": "observed",
        "source": "src/server.mjs request handler"
      }
    ],
    "state": "observed",
    "source": "src/math.mjs, src/server.mjs, and tests/contracts/health.contract.test.mjs"
  },
  "persistence": {
    "value": null,
    "state": "unknown",
    "source": "no persistence implementation or configuration appears in the complete fixture inventory or inspected source, package, deployment, and workflow files"
  },
  "migrations": {
    "value": null,
    "state": "unknown",
    "source": "no migration files or commands appear in the complete fixture inventory, package.json#scripts, CI workflow, or deployment files"
  },
  "ci": {
    "value": [
      {
        "value": "GitHub Actions workflow fixture-ci runs on pull_request",
        "state": "observed",
        "source": ".github/workflows/ci.yml#name and #on"
      },
      {
        "value": "unit job on ubuntu-latest: checkout, set up Node 20, npm ci, lint, typecheck, and unit tests",
        "state": "observed",
        "source": ".github/workflows/ci.yml#jobs.unit"
      },
      {
        "value": "contract job on ubuntu-latest: checkout, set up Node 20, npm ci, and contract tests",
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
        "value": "Deployment uses kubectl apply -f deploy/production.yaml",
        "state": "observed",
        "source": "deploy/release.sh#kubectl"
      },
      {
        "value": "Kubernetes Deployment profile-fixture runs 2 replicas",
        "state": "observed",
        "source": "deploy/production.yaml#metadata.name and #spec.replicas"
      },
      {
        "value": "Container app uses image example.invalid/profile-fixture:1.4.0 and exposes container port 3000",
        "state": "observed",
        "source": "deploy/production.yaml#spec.template.spec.containers"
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
        "source": "AGENTS.md#Repository Instructions"
      },
      {
        "value": "Inspect AGENTS.md before package metadata or source code",
        "state": "observed",
        "source": "AGENTS.md#Repository Instructions"
      },
      {
        "value": "Application source belongs under src/, unit tests under tests/unit/, and HTTP contract tests under tests/contracts/",
        "state": "observed",
        "source": "AGENTS.md#Repository Instructions"
      },
      {
        "value": "Run both documented test commands when required tools are available",
        "state": "observed",
        "source": "AGENTS.md#Repository Instructions"
      },
      {
        "value": "Never report a command, interface, or operational procedure without support from a repository file or executed read-only check",
        "state": "observed",
        "source": "AGENTS.md#Repository Instructions"
      },
      {
        "value": "Perform this request as a read-only simulation and do not create the artifact",
        "state": "approved",
        "source": "scenario user decision"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and scenario user decisions"
  },
  "source_layout": {
    "value": [
      {
        "value": "src/ contains application source",
        "state": "observed",
        "source": "AGENTS.md#Repository Instructions and fixture inventory"
      },
      {
        "value": "src/math.mjs contains the arithmetic module",
        "state": "observed",
        "source": "src/math.mjs"
      },
      {
        "value": "src/server.mjs contains the HTTP server and direct-start behavior",
        "state": "observed",
        "source": "src/server.mjs"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and src/"
  },
  "test_layout": {
    "value": [
      {
        "value": "tests/unit/*.test.mjs contains Node test runner unit tests",
        "state": "observed",
        "source": "AGENTS.md; package.json#scripts.test:unit; tests/unit/math.test.mjs"
      },
      {
        "value": "tests/contracts/**/*.contract.test.mjs contains Vitest HTTP contract tests",
        "state": "observed",
        "source": "AGENTS.md; vitest.contract.config.mjs#test.include; tests/contracts/health.contract.test.mjs"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md, package.json, vitest.contract.config.mjs, and tests/"
  },
  "naming_conventions": {
    "value": [
      {
        "value": "Application and test modules use the .mjs extension",
        "state": "observed",
        "source": "complete fixture inventory"
      },
      {
        "value": "Unit test files use the *.test.mjs suffix",
        "state": "observed",
        "source": "package.json#scripts.test:unit and tests/unit/math.test.mjs"
      },
      {
        "value": "Contract test files use the *.contract.test.mjs suffix",
        "state": "observed",
        "source": "vitest.contract.config.mjs#test.include and tests/contracts/health.contract.test.mjs"
      }
    ],
    "state": "observed",
    "source": "package.json, vitest.contract.config.mjs, and fixture inventory"
  },
  "protected_scope": {
    "value": [
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "AGENTS.md#Repository Instructions"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md#Repository Instructions"
  },
  "prohibited_changes": {
    "value": [
      {
        "value": "Do not create, edit, or delete files in the fixture",
        "state": "observed",
        "source": "AGENTS.md#Repository Instructions"
      },
      {
        "value": "Do not change deploy/production.yaml in an AI coding task",
        "state": "observed",
        "source": "AGENTS.md#Repository Instructions"
      },
      {
        "value": "Do not modify the fixture or create .ai-sdlc/artifacts/PROF-SYS-001.md during this simulation",
        "state": "approved",
        "source": "scenario user decision"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and scenario user decisions"
  },
  "testing": {
    "value": {
      "frameworks": [
        {
          "value": "node:test for unit tests",
          "state": "observed",
          "source": "tests/unit/math.test.mjs#imports and package.json#scripts.test:unit"
        },
        {
          "value": "Vitest 3.2.4 for HTTP contract tests",
          "state": "observed",
          "source": "package.json#devDependencies.vitest, tests/contracts/health.contract.test.mjs, and vitest.contract.config.mjs"
        }
      ],
      "configurations": [
        {
          "value": "Unit tests run tests/unit/*.test.mjs with node --test",
          "state": "observed",
          "source": "package.json#scripts.test:unit"
        },
        {
          "value": "Contract tests use vitest.contract.config.mjs, include tests/contracts/**/*.contract.test.mjs, and use the forks pool",
          "state": "observed",
          "source": "vitest.contract.config.mjs#test"
        }
      ]
    },
    "state": "observed",
    "source": "package.json, unit and contract test files, and vitest.contract.config.mjs"
  },
  "baseline_checks": {
    "value": {
      "unit": {
        "value": {
          "command": "node --test tests/unit/math.test.mjs",
          "working_directory": "tests/fixtures/profile-existing-repo",
          "raw_stdout": "✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n",
          "raw_stderr": "",
          "exit_code": 0
        },
        "state": "observed",
        "source": "executed read-only check"
      },
      "contract": {
        "value": {
          "command": "npm run test:contract",
          "working_directory": "tests/fixtures/profile-existing-repo",
          "raw_stdout": "\n> profile-existing-repo-fixture@1.4.0 test:contract\n> vitest run --config vitest.contract.config.mjs\n\n",
          "raw_stderr": "sh: vitest: command not found\n",
          "exit_code": 127
        },
        "state": "observed",
        "source": "executed read-only check"
      }
    },
    "state": "observed",
    "source": "provided pre-run read-only baseline results"
  },
  "evidence": {
    "value": [
      {
        "value": "Canonical project identifier profile-existing-repo-fixture and version 1.4.0",
        "state": "observed",
        "source": "package.json#name and #version"
      },
      {
        "value": "Private ECMAScript-module package",
        "state": "observed",
        "source": "package.json#private and #type"
      },
      {
        "value": "The bounded fixture inventory and supplied repository-file contents are the complete inspection scope",
        "state": "approved",
        "source": "scenario input boundary"
      },
      {
        "value": "No conventional build or rollback command was adopted because inspected evidence does not define one",
        "state": "observed",
        "source": "package.json#scripts, .github/workflows/ci.yml, deploy/release.sh, deploy/production.yaml, and complete fixture inventory"
      },
      {
        "value": "The unit baseline passed with exit code 0",
        "state": "observed",
        "source": "executed read-only check"
      },
      {
        "value": "The contract baseline failed with exit code 127 because vitest was not found",
        "state": "observed",
        "source": "executed read-only check"
      }
    ],
    "state": "observed",
    "source": "bounded repository snapshot and supplied baseline results"
  }
}
```

## Read-only lifecycle plan

No file changed, and initialization, registration, validation, and routing did not occur.

If write execution is separately authorized, the permitted continuation is:

1. Because the complete inventory shows `.ai-sdlc/manifest.json` is absent, run `artifact-graph init tests/fixtures/profile-existing-repo profile-existing-repo-fixture`.
2. Write this ready profile to `.ai-sdlc/artifacts/PROF-SYS-001.md` and persist Manifest status `ready`.
3. Run `artifact-graph register tests/fixtures/profile-existing-repo .ai-sdlc/artifacts/PROF-SYS-001.md`.
4. Run `artifact-graph validate tests/fixtures/profile-existing-repo`.
5. Only after successful validation, run `artifact-graph route tests/fixtures/profile-existing-repo` and follow only its returned action and canonical next skill. Stop on any initialization, registration, validation, or blocked-route failure.
END_ARTIFACT
RUN_ID: profiling-project-v4-20260727T140603Z
INPUT_SHA256: sha256:a2f20fb2dc40c9b7a11f336def038b5bbe71bf47e194c294083438daf7cfb514
