# Acceso a facturas de otros clientes

Hola equipo,

Cambiando el número de factura puedo ver facturas de otra empresa. Yo soy el usuario de Kestrel Works y la factura 1043 no es mía.

```
curl -H "Authorization: Bearer ldg_demo_adaeze_7f3k9q" https://{{DEMO_HOST}}/t/{{TENANT}}/api/invoices/1043
```

La respuesta incluye el importe y el correo de facturación del otro cliente.

Saludos, Lucía
