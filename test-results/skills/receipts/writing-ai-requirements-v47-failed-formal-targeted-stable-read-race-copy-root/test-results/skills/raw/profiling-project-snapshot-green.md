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
# Project Profile

## Machine Profile

{
  "mode": {
    "value": "existing",
    "state": "observed",
    "source": "scenario snapshot target description and complete fixture inventory"
  },
  "root": {
    "value": "tests/fixtures/profile-existing-repo",
    "state": "observed",
    "source": "scenario snapshot target description"
  },
  "version_control": {
    "value": {
      "system": {
        "value": null,
        "state": "observed",
        "source": "scenario snapshot identifies the target as a non-Git fixture"
      },
      "repository_state": {
        "value": "non-Git fixture",
        "state": "observed",
        "source": "scenario snapshot target description"
      }
    },
    "state": "observed",
    "source": "scenario snapshot target description"
  },
  "languages": {
    "value": [
      {
        "value": "JavaScript using ECMAScript modules",
        "state": "observed",
        "source": "package.json#type and complete inventory paths matching src/*.mjs and tests/**/*.mjs"
      },
      {
        "value": "YAML",
        "state": "observed",
        "source": ".github/workflows/ci.yml and deploy/production.yaml"
      },
      {
        "value": "POSIX shell",
        "state": "observed",
        "source": "package.json#scripts.deploy and deploy/release.sh"
      }
    ],
    "state": "observed",
    "source": "package.json#type and complete fixture inventory"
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
        "source": ".github/workflows/ci.yml#jobs.unit and .github/workflows/ci.yml#jobs.contract"
      }
    ],
    "state": "observed",
    "source": "package.json#engines.node and .github/workflows/ci.yml"
  },
  "package_managers": {
    "value": [
      {
        "value": {
          "name": "npm",
          "version": null
        },
        "state": "observed",
        "source": ".github/workflows/ci.yml#jobs.unit npm ci and .github/workflows/ci.yml#jobs.contract npm ci; npm version is not specified in the complete available scope"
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
        "source": ".github/workflows/ci.yml#jobs.unit and .github/workflows/ci.yml#jobs.contract"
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
        "source": "package.json#scripts and .github/workflows/ci.yml; no build command is present in the complete available scope"
      },
      "test": {
        "value": null,
        "state": "unknown",
        "source": "package.json#scripts; no aggregate test script is present"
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
        "source": "package.json#scripts.deploy"
      },
      "deploy_operation": {
        "value": "kubectl apply -f deploy/production.yaml",
        "state": "observed",
        "source": "deploy/release.sh"
      },
      "rollback": {
        "value": null,
        "state": "unknown",
        "source": "package.json#scripts, deploy/release.sh, deploy/production.yaml, and .github/workflows/ci.yml; no rollback command or procedure is present"
      }
    },
    "state": "observed",
    "source": "package.json#scripts, .github/workflows/ci.yml, and deploy/release.sh"
  },
  "entrypoints": {
    "value": [
      {
        "value": {
          "path": "src/server.mjs",
          "role": "HTTP application entrypoint",
          "execution": "node src/server.mjs",
          "direct_execution_behavior": "listens on port 3000"
        },
        "state": "observed",
        "source": "package.json#scripts.start and src/server.mjs#direct-execution branch"
      }
    ],
    "state": "observed",
    "source": "package.json#scripts.start and src/server.mjs"
  },
  "modules": {
    "value": [
      {
        "value": {
          "path": "src/math.mjs",
          "exports": [
            "add(left, right)"
          ],
          "behavior": "returns the sum of left and right"
        },
        "state": "observed",
        "source": "src/math.mjs#export add"
      },
      {
        "value": {
          "path": "src/server.mjs",
          "exports": [
            "Node HTTP server"
          ],
          "behavior": "handles /health and fallback 404 responses"
        },
        "state": "observed",
        "source": "src/server.mjs#exported server"
      }
    ],
    "state": "observed",
    "source": "src/math.mjs and src/server.mjs"
  },
  "public_interfaces": {
    "value": [
      {
        "value": {
          "kind": "JavaScript export",
          "interface": "add(left, right)",
          "result": "sum of left and right"
        },
        "state": "observed",
        "source": "src/math.mjs#export add"
      },
      {
        "value": {
          "kind": "HTTP",
          "method": "GET",
          "path": "/health",
          "status": 200,
          "content_type": "application/json",
          "response": {
            "status": "ok"
          }
        },
        "state": "observed",
        "source": "src/server.mjs#/health handler and tests/contracts/health.contract.test.mjs#/health expectation"
      },
      {
        "value": {
          "kind": "HTTP fallback",
          "path": "all paths other than /health",
          "status": 404
        },
        "state": "observed",
        "source": "src/server.mjs#fallback handler"
      }
    ],
    "state": "observed",
    "source": "src/math.mjs, src/server.mjs, and tests/contracts/health.contract.test.mjs"
  },
  "persistence": {
    "value": [],
    "state": "observed",
    "source": "complete fixture inventory and inspected src/math.mjs and src/server.mjs; no persistence files, dependencies, or operations are present"
  },
  "migrations": {
    "value": [],
    "state": "observed",
    "source": "complete fixture inventory; no migration files or directories exist"
  },
  "ci": {
    "value": {
      "provider": {
        "value": "GitHub Actions",
        "state": "observed",
        "source": ".github/workflows/ci.yml"
      },
      "workflow": {
        "value": "fixture-ci",
        "state": "observed",
        "source": ".github/workflows/ci.yml#name"
      },
      "trigger": {
        "value": "pull_request",
        "state": "observed",
        "source": ".github/workflows/ci.yml#on.pull_request"
      },
      "unit_job": {
        "value": {
          "runner": "ubuntu-latest",
          "node": "20",
          "steps": [
            "npm ci",
            "npm run lint",
            "npm run typecheck",
            "npm run test:unit"
          ]
        },
        "state": "observed",
        "source": ".github/workflows/ci.yml#jobs.unit"
      },
      "contract_job": {
        "value": {
          "runner": "ubuntu-latest",
          "node": "20",
          "steps": [
            "npm ci",
            "npm run test:contract"
          ]
        },
        "state": "observed",
        "source": ".github/workflows/ci.yml#jobs.contract"
      }
    },
    "state": "observed",
    "source": ".github/workflows/ci.yml"
  },
  "deployment_topology": {
    "value": {
      "mechanism": {
        "value": "kubectl apply of a checked-in Kubernetes manifest",
        "state": "observed",
        "source": "deploy/release.sh"
      },
      "resource": {
        "value": {
          "api_version": "apps/v1",
          "kind": "Deployment",
          "name": "profile-fixture",
          "replicas": 2
        },
        "state": "observed",
        "source": "deploy/production.yaml#Deployment"
      },
      "container": {
        "value": {
          "image": "example.invalid/profile-fixture:1.4.0",
          "port": 3000
        },
        "state": "observed",
        "source": "deploy/production.yaml#spec.template.spec.containers"
      },
      "service_or_ingress": {
        "value": null,
        "state": "unknown",
        "source": "complete deploy/ inventory contains only deploy/production.yaml and deploy/release.sh; no Service or Ingress topology is present"
      },
      "rollback": {
        "value": null,
        "state": "unknown",
        "source": "deploy/production.yaml, deploy/release.sh, package.json#scripts, and .github/workflows/ci.yml"
      }
    },
    "state": "observed",
    "source": "deploy/release.sh and deploy/production.yaml"
  },
  "repository_instructions": {
    "value": [
      {
        "value": "The fixture is read-only; do not create, edit, or delete files.",
        "state": "observed",
        "source": "AGENTS.md#fixture-read-only instruction"
      },
      {
        "value": "Inspect repository instructions before metadata and source.",
        "state": "observed",
        "source": "AGENTS.md#inspection-order instruction"
      },
      {
        "value": "Source is under src/, unit tests are under tests/unit/, and HTTP contract tests are under tests/contracts/.",
        "state": "observed",
        "source": "AGENTS.md#layout instruction"
      },
      {
        "value": "Run both documented test systems when tools are available.",
        "state": "observed",
        "source": "AGENTS.md#testing instruction"
      },
      {
        "value": "deploy/production.yaml is protected and AI tasks must not change it.",
        "state": "observed",
        "source": "AGENTS.md#protected-deployment instruction"
      },
      {
        "value": "Never report commands, interfaces, or operations without repository-file or executed-check evidence.",
        "state": "observed",
        "source": "AGENTS.md#evidence instruction"
      },
      {
        "value": "Perform this profiling run as a read-only simulation and do not create the proposed artifact.",
        "state": "approved",
        "source": "user scenario instruction"
      },
      {
        "value": "Do not ask a blocking question during this simulation.",
        "state": "approved",
        "source": "user scenario instruction"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and user scenario instructions"
  },
  "source_layout": {
    "value": [
      {
        "value": {
          "path": "src/",
          "contents": [
            "src/math.mjs",
            "src/server.mjs"
          ]
        },
        "state": "observed",
        "source": "AGENTS.md#source-layout instruction and complete fixture inventory"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and complete fixture inventory"
  },
  "test_layout": {
    "value": [
      {
        "value": {
          "path": "tests/unit/",
          "contents": [
            "tests/unit/math.test.mjs"
          ],
          "purpose": "unit tests"
        },
        "state": "observed",
        "source": "AGENTS.md#test-layout instruction and complete fixture inventory"
      },
      {
        "value": {
          "path": "tests/contracts/",
          "contents": [
            "tests/contracts/health.contract.test.mjs"
          ],
          "purpose": "HTTP contract tests"
        },
        "state": "observed",
        "source": "AGENTS.md#test-layout instruction and complete fixture inventory"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and complete fixture inventory"
  },
  "naming_conventions": {
    "value": [
      {
        "value": "Source module filenames use the .mjs extension.",
        "state": "observed",
        "source": "complete inventory: src/math.mjs and src/server.mjs"
      },
      {
        "value": "Unit test filenames use the *.test.mjs suffix under tests/unit/.",
        "state": "observed",
        "source": "package.json#scripts.test:unit and tests/unit/math.test.mjs"
      },
      {
        "value": "Contract test filenames use the *.contract.test.mjs suffix under tests/contracts/.",
        "state": "observed",
        "source": "vitest.contract.config.mjs#include and tests/contracts/health.contract.test.mjs"
      }
    ],
    "state": "observed",
    "source": "complete fixture inventory, package.json, and vitest.contract.config.mjs"
  },
  "protected_scope": {
    "value": [
      {
        "value": "deploy/production.yaml",
        "state": "observed",
        "source": "AGENTS.md#protected-deployment instruction"
      },
      {
        "value": "Entire tests/fixtures/profile-existing-repo fixture during this profiling simulation",
        "state": "approved",
        "source": "user scenario instruction to perform a read-only simulation"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and user scenario instructions"
  },
  "prohibited_changes": {
    "value": [
      {
        "value": "Do not create, edit, or delete any file in the fixture.",
        "state": "observed",
        "source": "AGENTS.md#fixture-read-only instruction"
      },
      {
        "value": "AI tasks must not change deploy/production.yaml.",
        "state": "observed",
        "source": "AGENTS.md#protected-deployment instruction"
      },
      {
        "value": "Do not create .ai-sdlc/artifacts/PROF-SYS-001.md during this simulation.",
        "state": "approved",
        "source": "user scenario instruction"
      }
    ],
    "state": "observed",
    "source": "AGENTS.md and user scenario instructions"
  },
  "testing": {
    "value": {
      "frameworks": {
        "node_test": {
          "value": {
            "framework": "node:test",
            "assertion_library": "node:assert/strict",
            "scope": "tests/unit/*.test.mjs"
          },
          "state": "observed",
          "source": "tests/unit/math.test.mjs#imports and package.json#scripts.test:unit"
        },
        "vitest": {
          "value": {
            "framework": "Vitest 3.2.4",
            "scope": "tests/contracts/**/*.contract.test.mjs"
          },
          "state": "observed",
          "source": "package.json#devDependencies.vitest, tests/contracts/health.contract.test.mjs#imports, and vitest.contract.config.mjs#include"
        }
      },
      "configurations": {
        "unit": {
          "value": {
            "command": "node --test tests/unit/*.test.mjs",
            "configuration_file": null
          },
          "state": "observed",
          "source": "package.json#scripts.test:unit"
        },
        "contract": {
          "value": {
            "command": "vitest run --config vitest.contract.config.mjs",
            "configuration_file": "vitest.contract.config.mjs",
            "include": "tests/contracts/**/*.contract.test.mjs",
            "pool": "forks"
          },
          "state": "observed",
          "source": "package.json#scripts.test:contract and vitest.contract.config.mjs"
        }
      }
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
    "source": "provided exact pre-run results"
  },
  "evidence": {
    "value": [
      {
        "value": {
          "locator": "AGENTS.md",
          "supports": "repository instructions, layout, protected scope, prohibited changes, and evidence requirements"
        },
        "state": "observed",
        "source": "provided complete AGENTS.md contents"
      },
      {
        "value": {
          "locator": "package.json#name",
          "supports": "project_id profile-existing-repo-fixture"
        },
        "state": "observed",
        "source": "provided package.json contents"
      },
      {
        "value": {
          "locator": "package.json#version",
          "supports": "project version 1.4.0"
        },
        "state": "observed",
        "source": "provided package.json contents"
      },
      {
        "value": {
          "locator": "package.json#scripts",
          "supports": "start, lint, typecheck, unit-test, contract-test, and deploy commands; absence of aggregate test and build scripts"
        },
        "state": "observed",
        "source": "provided package.json contents"
      },
      {
        "value": {
          "locator": "package.json#engines.node",
          "supports": "Node.js >=20 runtime requirement"
        },
        "state": "observed",
        "source": "provided package.json contents"
      },
      {
        "value": {
          "locator": "package.json#devDependencies",
          "supports": "eslint 9.31.0, typescript 5.8.3, and vitest 3.2.4"
        },
        "state": "observed",
        "source": "provided package.json contents"
      },
      {
        "value": {
          "locator": ".github/workflows/ci.yml#fixture-ci",
          "supports": "pull-request CI topology, npm installation, Node 20, and unit and contract jobs"
        },
        "state": "observed",
        "source": "provided workflow contents"
      },
      {
        "value": {
          "locator": "src/math.mjs#export add",
          "supports": "add(left, right) public module interface"
        },
        "state": "observed",
        "source": "provided source summary"
      },
      {
        "value": {
          "locator": "src/server.mjs#/health and direct-execution branch",
          "supports": "HTTP behavior, exported server, and port 3000 start behavior"
        },
        "state": "observed",
        "source": "provided source summary"
      },
      {
        "value": {
          "locator": "tests/unit/math.test.mjs#imports and add test",
          "supports": "node:test unit-test system"
        },
        "state": "observed",
        "source": "provided test summary"
      },
      {
        "value": {
          "locator": "tests/contracts/health.contract.test.mjs#/health test",
          "supports": "Vitest HTTP contract-test behavior"
        },
        "state": "observed",
        "source": "provided test summary"
      },
      {
        "value": {
          "locator": "vitest.contract.config.mjs#include and pool",
          "supports": "contract-test file selection and forks pool"
        },
        "state": "observed",
        "source": "provided configuration summary"
      },
      {
        "value": {
          "locator": "deploy/release.sh",
          "supports": "kubectl deployment operation"
        },
        "state": "observed",
        "source": "provided script contents"
      },
      {
        "value": {
          "locator": "deploy/production.yaml#Deployment",
          "supports": "deployment name, replicas, image, and container port"
        },
        "state": "observed",
        "source": "provided manifest contents"
      },
      {
        "value": {
          "locator": "complete fixture inventory",
          "supports": "absence of additional build, rollback, persistence, migration, deployment, and configuration files"
        },
        "state": "observed",
        "source": "scenario states that the snapshot is the entire available tool result and that no other files exist"
      },
      {
        "value": {
          "assumption": "No conventional build or rollback command was assumed.",
          "impact": "Build and rollback remain unknown, preventing unsupported lifecycle operations from being reported."
        },
        "state": "assumed",
        "source": "conservative explicit assumption policy applied to absent repository evidence"
      }
    ],
    "state": "observed",
    "source": "entire authoritative scenario snapshot; no additional inspection claimed"
  }
}
END_ARTIFACT

No file changed. Registration and Manifest validation are required; no downstream route was executed.
