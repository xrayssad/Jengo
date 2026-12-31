"""Manage admin accounts. Uses the Supabase project in backend/.env.

  venv/bin/python -m scripts.manage_admin list
  venv/bin/python -m scripts.manage_admin grant USERNAME
  venv/bin/python -m scripts.manage_admin remove USERNAME
  venv/bin/python -m scripts.manage_admin lock USERNAME     # remove admin, new random password, ban sign-in

grant, remove and lock only show the account until you add --yes.
No password is accepted, printed or stored here: an admin signs in with their own account.
"""

import argparse
import secrets
import sys


def admins(client) -> list[dict]:
    res = client.table("profiles").select("id,username,email,role").eq("role", "admin").execute()
    return res.data or []


def find(client, username: str) -> dict:
    name = username.strip().lstrip("@")
    res = client.table("profiles").select("id,username,email,role").eq("username", name).limit(2).execute()
    rows = res.data or []
    if len(rows) != 1:
        raise SystemExit(f"Expected one account named {name}, found {len(rows)}")
    return rows[0]


def set_role(client, row: dict, role: str) -> None:
    res = client.table("profiles").update({"role": role}).eq("id", row["id"]).execute()
    if not res.data or res.data[0].get("role") != role:
        raise SystemExit("The role was not saved")


def run(client, action: str, username: str = "", yes: bool = False) -> str:
    if action == "list":
        return "\n".join(f"@{row['username']} {row.get('email') or '-'}" for row in admins(client)) or "No admins"
    row = find(client, username)
    label = f"@{row['username']} (role: {row.get('role') or 'user'})"
    if action in {"remove", "lock"} and not [a for a in admins(client) if a["id"] != row["id"]]:
        raise SystemExit("No other admin would remain. Grant another account first.")
    if not yes:
        return f"Would {action} {label}. Add --yes to do it."
    if action == "grant":
        set_role(client, row, "admin")
    else:
        set_role(client, row, "user")
    if action == "lock":
        client.auth.admin.update_user_by_id(row["id"], {"password": secrets.token_urlsafe(40), "ban_duration": "876000h"})
    return f"Done: {action} {label}"


def main(argv=None) -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("action", choices=["list", "grant", "remove", "lock"])
    parser.add_argument("username", nargs="?", default="")
    parser.add_argument("--yes", action="store_true")
    args = parser.parse_args(argv)
    if args.action != "list" and not args.username:
        parser.error("username is required")
    from dotenv import load_dotenv

    load_dotenv()
    from app.security import db

    print(run(db(), args.action, args.username, args.yes))


if __name__ == "__main__":
    main(sys.argv[1:])
