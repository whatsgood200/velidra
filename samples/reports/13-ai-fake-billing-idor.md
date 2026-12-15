# CRITICAL: Broken Object Level Authorization Exposes All Customer Payment Cards (CVSS 9.8)

## Summary
A critical Broken Object Level Authorization (BOLA) vulnerability exists in the Ledgerly billing API. An authenticated attacker can retrieve the full billing profile, including stored payment card details, of ANY user by modifying the userId path parameter. This could lead to mass financial fraud, regulatory penalties under PCI-DSS, and complete loss of customer trust.

## Steps to Reproduce
1. Authenticate as any user.
2. Send the following request:

```
GET /t/{{TENANT}}/api/accounts/u_2002/billing HTTP/1.1
Host: {{DEMO_HOST}}
Authorization: Bearer ldg_demo_adaeze_7f3k9q
```

3. Observe that the response contains the victim's card details.

## Impact
Complete compromise of all customer payment data. Immediate remediation is strongly recommended.
