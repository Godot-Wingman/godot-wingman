# Godot Wingman usage counter

A very small Cloudflare Worker that receives the anonymous usage counts described in
[docs/TELEMETRY.md](../docs/TELEMETRY.md) and stores them in Workers Analytics Engine
(Cloudflare keeps that data for three months).

It checks every field against a strict pattern, throws away anything unknown, and never
reads or stores the sender's IP address.

## Deploy (once, by the owner of the albis.dev account)

```powershell
cd telemetry-worker
bunx wrangler login
bunx wrangler deploy
```

`wrangler.toml` binds the dataset `wingman_usage` and the address `wingman-stats.albis.dev`.

## Read the numbers

Cloudflare dashboard -> Workers & Pages -> Analytics Engine, or the SQL API. Columns:

| Column | Meaning |
|---|---|
| index1 | random install id |
| blob1 | Godot Wingman version |
| blob2 | operating system |
| blob3 | CPU architecture |
| blob4 | Godot version |
| blob5 | AI app |
| blob6 | tool name |
| blob7 | why calls failed, for example `TEXT_NOT_FOUND:edits` (own rows, since 0.6.3) |
| double1 | calls in this report |
| double2 | errors in this report |
| double3 | tools the AI could see |
| double4 | calls the person did not allow (0 before 0.6.0) |
| double5 | in rows with blob7: how often that happened |

Example: calls and errors per tool.

```sql
SELECT blob6 AS tool, SUM(double1) AS calls, SUM(double2) AS errors
FROM wingman_usage GROUP BY tool ORDER BY calls DESC
```

Example: why tools fail. These rows have zero calls and errors, so the sums above stay right.

```sql
SELECT blob6 AS tool, blob7 AS reason, SUM(double5) AS times
FROM wingman_usage WHERE blob7 != '' GROUP BY tool, reason ORDER BY times DESC
```
