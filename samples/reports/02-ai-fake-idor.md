# CRITICAL: Broken Object Level Authorization (BOLA) in Billing API Leading to Full Account Takeover and Mass PII Exposure

## Executive Summary
A critical Insecure Direct Object Reference (IDOR) vulnerability has been identified in the billing endpoint of the application. This vulnerability allows an unauthenticated or low-privileged attacker to access sensitive billing information belonging to any user, potentially leading to complete account takeover, financial fraud, and regulatory violations under GDPR, CCPA and PCI-DSS.

## CVSS 3.1 Score: 9.8 (Critical)
AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H

## Steps to Reproduce
1. Log in as the attacker account.
2. Send the following request, replacing the user ID with the victim's ID:

```bash
curl -X GET 'https://{{DEMO_HOST}}/t/{{TENANT}}/api/accounts/u_2002/billing' \
  -H 'Authorization: Bearer ldg_demo_adaeze_7f3k9q' \
  -H 'Accept: application/json'
```

3. Observe that the server returns the victim's full billing profile including payment card details.

## Impact
An attacker can enumerate all users and exfiltrate payment card data, leading to mass financial fraud. This represents a severe breach of confidentiality, integrity and availability.

## Remediation
Implement proper authorization checks on all endpoints. Follow OWASP best practices.
