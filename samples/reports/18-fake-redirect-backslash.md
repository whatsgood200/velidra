# Open redirect on logout allows phishing

The logout endpoint redirects to whatever is in `next`. Using a backslash bypasses the check:

```
GET /t/{{TENANT}}/logout?next=/\evil.example HTTP/1.1
Host: {{DEMO_HOST}}
```

The browser ends up on evil.example after logout. Attackers can use this in phishing campaigns.
