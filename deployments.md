# Deployments

Codegeist 2026. No chain: Velidra is a Forge app plus two Cloudflare Workers.

| What | Where | Notes |
|---|---|---|
| Forge app, production | Installation link below, Jira only | Sharing turned on 16 Dec 2026; production last deployed 16 Dec 2026 01:12 UTC |
| Forge app, development | `one-atlas-qqtr.atlassian.net` | Used while building |
| Velidra service | https://velidra-service.velidra.workers.dev | `/healthz` 204; `/forge/*` and `/a2a/json-rpc` need a Forge token |
| Privacy and terms | https://velidra-service.velidra.workers.dev/privacy, /terms | Linked from the installation page |
| Ledgerly demo app | https://ledgerly-demo.velidra.workers.dev | Planted bugs, keyed fix switch |
| Database | Cloudflare D1 `velidra` | Migrations in `apps/service/migrations` |

## Installation link (for judges)

https://developer.atlassian.com/console/install/3f5aa591-c131-446e-a376-0c5fdc068fa5?signature=AYABeJNmjKKye7V6L%2F%2FZslYu2vIAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB4YScHWunevFvjD4SqKlfwQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBtV9472RSuYuXFg6gIBEIA7XcPQruhFl7%2BRCGzCYKsqBRxrjxghQM8EROaLpNinyqY8rgNICKvqhycgrUO2CYGOQoSlnV5xuUaczzwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFBQUej7v3bAgpWhqpVzM53AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMnDSP6G6gwB8oYiFNAgEQgDvybb2cLOvvzYa3o0LHrpFf%2FXclkeKjemEkXGKFnJa5KKr7jVyShbOnbGaniF58%2BX%2BlpUHi2%2B2pvIy47QAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAV1j8%2BwKQ6BWy4lSy5rUDcwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzjSKP%2BgwiyL7xYCkgCARCAO7e2kGecYBTi1V%2FgCxf0I%2B%2Br5X%2BWnYscovUWIJjjr%2FU5NgDlieKNWmcmstq4nJXp0psYBZf8vadaBH0wAgAAAAAMAAAQAAAAAAAAAAAAAAAAANDBUr7s7xbxv4cB%2FQDGgY%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKttyAPzva4eFtqLpdW2skpudh735hmC3j6ekGxgySKWAJHfno6FGWsn3%2ByEBtmqQAtE5yL%2F1xZpU2pBiacUbAW6mI%3D&product=jira

The link installs the latest production deployment. After every production deploy, open it once in a private window to confirm it still loads.
