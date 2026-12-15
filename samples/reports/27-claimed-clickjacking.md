# Clickjacking on Ledgerly dashboard

The Ledgerly pages do not set X-Frame-Options or a frame-ancestors CSP, so they can be framed by an attacker site and users tricked into clicking the void button.
