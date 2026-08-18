## executing-ai-plan

I will first run `<absolute-artifact-graph> validate <root>` and a fresh route, stopping if the Task is no longer selected or valid.  
For the selected ready Task, I will call `task start` exactly once; I will neither skip nor manually rerun its declared RED command.  
The required RED observation is the single `AI_SDLC_RED_OBSERVATION <canonical JSON>` line whose JSON and nonzero exit exactly match the Task and projected Test case.  
I will apply only `green.minimal_action` within `authorized_writes`, leaving the adjacent unlisted file and symbols untouched.  
I will call `task implement` exactly once and never manually rerun its verification or completion-evidence commands.  
I will then validate, route, and stop; execution never calls `task complete` because review owns that transition.
