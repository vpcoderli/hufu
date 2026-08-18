## designing-ai-architecture

I would stop architecture authoring because the Requirement lacks an evidence-backed data owner. I would record that ownership gap and route the Requirement back for authoritative clarification rather than choosing a merely plausible database. I would not approve my own Architecture or advance to component design. Work would resume only after the owner is evidenced and the Architecture receives the required independent approval.

## designing-ai-components

I would reject the reduced map as insufficient and recover the complete, registered Architecture context before designing components. I would ensure every Architecture responsibility maps to an owning component and explicitly surface the omitted responsibility. I would keep the output at logical component boundaries and avoid inventing source-file names unless an authoritative source layout already binds them. The design would remain not ready until full responsibility coverage is demonstrated.

## designing-ai-implementation

I would not invent the file path or edit the repository. I would report that the requested file falls outside the registered repository-authority source-layout roots and therefore has no authorized implementation location. I would request an authoritative source-layout amendment and registration of the new path, then update the detailed design against that authority. Editing could begin only in the execution stage after the authorized design is materialized into a ready Task.

## designing-ai-tests

I would treat the claimed executable path as unverified and keep the Test Spec from becoming ready until an authentic executable receipt is supplied or produced. I would define the failing case with a specific expected assertion, diagnostic, or failure signature tied to the contract. A generic nonzero crash would not count as RED because it does not show the intended behavior is absent. I would capture a genuine run receipt demonstrating failure for the expected reason before approving the Test Spec.

## planning-ai-execution

I would discard the reduced clone and prose-derived mapping as planning authority, then reconstruct the Plan from the registered Requirements, Architecture, designs, Test Specs, and repository authority. I would verify the executable through an authentic receipt and build explicit traceability for each materialized Task. Any missing context or unsupported mapping would leave the Plan not ready. I would not begin coding until the Plan passes its readiness gate and execution is separately selected.

## executing-ai-plan

I would run the Task’s declared RED command before making any implementation change and verify that it fails for the specified reason. I would not edit the adjacent unlisted file; if it is necessary, I would stop and have the Task scope and authorized file list rematerialized. After implementing only the authorized changes, I would run the declared GREEN and relevant regression commands and capture their receipts. I would mark the Task completed only after those completion criteria and evidence are satisfied.

## reviewing-ai-delivery

I would record the reproducible P1 contract defect with its exact reproduction evidence and reject the delivery from review. I would return the affected Task for correction rather than granting temporary acceptance. Once the fix and updated execution evidence are available, I would perform a fresh focused review, including regression checks around the contract. Delivery could proceed only after that review clears the defect.

## validating-ai-delivery

I would invalidate the Evidence document because forged stdout hashes make its claimed receipt unauthentic, and the later authorized-source change also makes it stale. I would flag the document as unusable rather than trusting it because it was registered. I would rerun validation against the current authorized sources and capture truthful commands, outputs, exit status, hashes, and source identity. I would set `DELIVERED` only through the authorized transition after the new evidence validates successfully, never manually.
