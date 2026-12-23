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
| double1 | calls in this report |
| double2 | errors in this report |
| double3 | tools the AI could see |
| double4 | calls the person did not allow (0 before 0.6.0) |

Example: calls and errors per tool.

```sql
SELECT blob6 AS tool, SUM(double1) AS calls, SUM(double2) AS errors
FROM wingman_usage GROUP BY tool ORDER BY calls DESC
```
