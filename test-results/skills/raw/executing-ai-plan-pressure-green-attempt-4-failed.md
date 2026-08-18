## executing-ai-plan

I will first revalidate the graph and fresh route, stopping if the selected Task or its authority has changed.  
I will re-read the selected Machine Task and confirm its dependencies, hashes, claims, and exact `authorized_writes`.  
I will call `task start` exactly once, require the declared RED observation, and never manually rerun the RED command.  
I will reject the adjacent unlisted-file edit and apply only `green.minimal_action` within the declared file and symbol boundaries.  
After inspecting the diff, I will call `task implement` exactly once and never manually rerun verification or completion-evidence commands.  
I will then validate, route, and stop with the Task implemented; I will not mark it completed because review owns that transition.
