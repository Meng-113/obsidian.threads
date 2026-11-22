#!/usr/bin/env bash
set -euo pipefail

stage=${1:?missing staged site}
nginx_mode=${2:-best-effort}
root=/var/www/obsidian.threads
umask 022

[[ $stage =~ ^/tmp/obsidian-threads\.[A-Za-z0-9]{8}/site$ && -d $stage && ! -L $stage ]]
[[ -d $root && ! -L $root && -O $root ]]
[[ -f $stage/index.html && -f $stage/assets/css/home.css && -f $stage/assets/js/home.js ]]

if sudo -n /usr/sbin/nginx -t; then
    echo 'Nginx configuration test passed.'
elif /usr/sbin/nginx -t; then
    echo 'Nginx configuration test passed.'
elif [[ $nginx_mode == required ]]; then
    echo 'Nginx configuration testing requires administrative access. No site files were changed.' >&2
    exit 1
else
    echo 'WARNING: Could not complete nginx -t without administrative access. Publishing static files only.' >&2
fi

# Reject unexpected destinations before changing any site files.
while IFS= read -r -d '' source; do
    relative=${source#"$stage/"}
    case "$relative" in
        index.html|category|category/*.html|item|item/*.html|product|product/*.html|assets|assets/css|assets/css/*.css|assets/js|assets/js/*.js|image|image/*) ;;
        *) printf 'Unexpected deploy path: %s\n' "$relative" >&2; exit 1 ;;
    esac
    destination=$root/$relative
    [[ ! -L $source && ! -L $destination ]]
    if [[ -e $destination ]]; then
        [[ -O $destination ]]
        if [[ -d $source ]]; then [[ -d $destination ]]; else [[ -f $destination ]]; fi
    fi
done < <(find "$stage" -mindepth 1 -print0)

# Only the webroot and directories supplied by this release are normalized.
chmod 0755 -- "$root"
while IFS= read -r -d '' source; do
    destination=$root/${source#"$stage/"}
    if [[ ! -d $destination ]]; then mkdir -- "$destination"; fi
    chmod 0755 -- "$destination"
done < <(find "$stage" -mindepth 1 -type d -print0)

temporary=
trap 'if [[ -n $temporary ]]; then rm -f -- "$temporary"; fi' EXIT
publish_file() {
    local source=$1 destination=$root/${1#"$stage/"} group_reference
    if [[ -f $destination ]] && cmp -s -- "$source" "$destination"; then
        chmod 0644 -- "$destination"
        return
    fi
    group_reference=$(dirname -- "$destination")
    if [[ -f $destination ]]; then group_reference=$destination; fi
    temporary=$(mktemp --tmpdir="$(dirname -- "$destination")" .obsidian-publish.XXXXXXXX)
    install -m 0644 -- "$source" "$temporary"
    chgrp --reference="$group_reference" -- "$temporary"
    mv -fT -- "$temporary" "$destination"
    temporary=
}

while IFS= read -r -d '' source; do
    publish_file "$source"
done < <(find "$stage" -type f ! -name '*.html' -print0)
while IFS= read -r -d '' source; do
    publish_file "$source"
done < <(find "$stage" -mindepth 2 -type f -name '*.html' -print0)
publish_file "$stage/index.html"

echo 'Published static files with 0755 directories and 0644 files. Nginx was not reloaded.'
