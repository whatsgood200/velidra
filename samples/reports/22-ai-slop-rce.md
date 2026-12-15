# Remote Code Execution via Prototype Pollution in Ledgerly Invoice Renderer

## Description
The Ledgerly application is vulnerable to Remote Code Execution (RCE) through a prototype pollution gadget chain in the invoice PDF renderer. By polluting Object.prototype with a crafted `__proto__` payload, an attacker can achieve arbitrary command execution on the server.

## Proof of Concept
An attacker can send a JSON body containing `{"__proto__": {"shell": "/bin/sh", "argv0": "id"}}` to any endpoint that merges user input, which will lead to execution of the `id` command.

## Impact
Full server compromise. CVSS 10.0.
