#!/bin/sh
cd "$(dirname "$0")"
{ cat head.html body.html; printf '<script>\n{\n'; cat engine.js ui.js; printf '}\n</script>\n</body>\n</html>\n'; } > index.html
wc -c index.html
