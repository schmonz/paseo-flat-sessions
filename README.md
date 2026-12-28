# Flat Sessions for Paseo

See [the overview](OVERVIEW.md) for how the sidebar sorts sessions and detects
requests for input. Requires Paseo 0.21.5 or later.

## Install

Run this on each Paseo daemon that should provide the sidebar.

```sh
paseo plugin install https://github.com/schmonz/paseo-flat-sessions.git
```

Select **Flat Sessions** in Settings → Sidebar. To switch back, use **Toggle
Flat Sessions sidebar** in the Command Center.

## Development

```sh
npm ci --ignore-scripts
npm run typecheck
```
