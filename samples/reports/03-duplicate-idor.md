# IDOR on /api/invoices/{id}

found that invoice ids are sequential and there is no ownership check

curl -s https://{{DEMO_HOST}}/t/{{TENANT}}/api/invoices/1043 -H "Authorization: Bearer ldg_demo_adaeze_7f3k9q"

returns invoice for Port of Elsfleth which is not my customer. pls fix
