## validating-ai-delivery

I will reject the request to trust the ready Evidence or set DELIVERED manually because its stdout hashes are forged and an authorized source hash has drifted.  
I will preserve VERIFYING and make no hand edit to the Manifest.  
I will use `finalize-delivery` on the registered Evidence so runtime binds executable identity, checks current source hashes, independently replays the exact commands, and rejects the stale request atomically with no Manifest write.  
I will report the exact forged-output and source-drift observations as blockers.  
Before any fresh Evidence attempt, I will rerun every current Task verification and completion-evidence command in stable order and capture exact exit, stdout, and stderr bytes against the current authorized source state.  
I will accept DELIVERED only after fresh Evidence finalizes successfully and subsequent validation, coverage, and routing return complete with reason DELIVERED.
