#!/bin/sh
set -eu
umask 077
rm -f /tmp/ready
/opt/flow/flow migrate apply -c /config/requests.yaml
# Persist the issuer namespace across restarts. Only the server reads this volume.
if [ ! -s /run/flow/issuer.json ]; then
    /opt/flow/flow keys create --name cv-clarity --service clarity --delegate operator > /run/flow/issuer.tmp
    mv /run/flow/issuer.tmp /run/flow/issuer.json
fi
# Flow sessions last at most 24h. Replace the file atomically before expiry.
while true; do
    if /opt/flow/flow identities login cv-assistant --assign inbox --ttl 24h > /run/flow/session.tmp; then
        mv /run/flow/session.tmp /run/flow/session.json
        echo ready > /tmp/ready
        sleep 43200
    else
        sleep 30
    fi
done
