# Backup job image: the script is baked in, so no bind mount from the repository is needed.
# This keeps the stack deployable from Git (e.g. Portainer), where relative bind mounts don't work.
FROM mariadb:11.8
COPY backup.sh /usr/local/bin/backup.sh
RUN chmod +x /usr/local/bin/backup.sh
ENTRYPOINT ["/usr/local/bin/backup.sh"]
