#!/bin/sh
set -e

# Optimized URL Replacement Script
# Uses pre-generated manifests to avoid expensive find+grep operations at runtime

# Placeholder addresses compiled into the apps, see the ENV block in the Dockerfile
replace_urls_in_file() {
  if [ -f "$1" ]; then
    sed -e "s|https://next-api.useplunk.com|$API_URI|g" \
        -e "s|https://next-app.useplunk.com|$DASHBOARD_URI|g" \
        -e "s|https://www.useplunk.com|$LANDING_URI|g" \
        -e "s|https://docs.useplunk.com|$WIKI_URI|g" \
        "$1" > "$1.tmp" && mv "$1.tmp" "$1"
  fi
}

replace_urls_in_app() {
  local app=$1
  local app_dir=$2
  # Paths relative to app_dir, written at build time by generate-url-manifest.sh
  local url_manifest="$app_dir/.next/url-manifest.txt"
  local sitemap_manifest="$app_dir/.next/sitemap-manifest.txt"

  echo "📝 Replacing URLs in $app: $(wc -l < "$url_manifest" | tr -d ' ') build files, $(wc -l < "$sitemap_manifest" | tr -d ' ') sitemap files"

  while IFS= read -r file; do
    replace_urls_in_file "$app_dir/$file"
  done < "$url_manifest"

  while IFS= read -r file; do
    replace_urls_in_file "$app_dir/$file"
  done < "$sitemap_manifest"

  # Only the wiki has one
  replace_urls_in_file "$app_dir/openapi.local.json"

  # Generate .env file for server-side Next.js standalone
  cat > "$app_dir/.env" << EOF
# Runtime environment configuration
# Generated at container startup from environment variables
API_URI=${API_URI}
DASHBOARD_URI=${DASHBOARD_URI}
LANDING_URI=${LANDING_URI}
WIKI_URI=${WIKI_URI}
EOF

  echo "✅ URL replacement complete for $app"
}
