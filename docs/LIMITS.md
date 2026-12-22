# Limits

Where This One fails, what it refuses to answer, and which parts of a check the server can trust. The rules behind each answer are in [ARCHITECTURE.md](ARCHITECTURE.md).

A match means the worker's photo and aim agreed with the marked photo under the rules in `engine/rules.js`. It says nothing about whether the equipment is isolated, drained or safe to open, and it does not replace a permit, a lockout or a tag.

## Not yet tested

These parts are written, but nobody has seen them work on a real site yet:

- opening the panel inside a Jira job, and the camera or file picker inside it
- the workflow validator blocking and then allowing a real transition
- the near miss comment appearing on a real job
- the Rovo agent answering a question, and any MCP client calling the tools
- a real phone camera, including poor light, glare, motion blur and dirty lenses

The unit tests cover the decision rules and the start gate with a fake store. They do not touch Jira, Forge storage, a browser or OpenCV.
