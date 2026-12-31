"""Manage admin accounts. Uses the Supabase project in backend/.env.

  venv/bin/python -m scripts.manage_admin list
  venv/bin/python -m scripts.manage_admin create USERNAME   # new account, admin from the start
  venv/bin/python -m scripts.manage_admin grant USERNAME
  venv/bin/python -m scripts.manage_admin remove USERNAME
  venv/bin/python -m scripts.manage_admin lock USERNAME     # remove admin, new random password, ban sign-in

Everything except list only shows what it would do until you add --yes.
create writes a random password to ~/jengo-admin-USERNAME.txt (readable by you only), never to the
screen or the repository. Its address cannot receive mail, so "forgot password" cannot reach it.
"""

import argparse
import os
import re
import secrets
import sys
from pathlib import Path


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


def create(client, username: str, yes: bool, folder: Path) -> str:
    name = username.strip().lstrip("@")
    if not re.fullmatch(r"[A-Za-z0-9_]{3,20}", name):
        raise SystemExit("Username: 3-20 letters, numbers or _")
    if client.table("profiles").select("id").ilike("username", name.replace("_", r"\_")).execute().data:
        raise SystemExit(f"@{name} already exists. Use grant.")
    if not yes:
        return f"Would create @{name} as admin. Add --yes to do it."
    # .invalid is reserved and can never be registered, so nobody can receive a reset link.
    email, password = f"{name.lower()}@admin.invalid", secrets.token_urlsafe(18)
    path = folder / f"jengo-admin-{name}.txt"
    handle = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(handle, "w") as out:
        out.write(f"Username: {name}\nPassword: {password}\n")
    user_id = None
    try:
        made = client.auth.admin.create_user(
            {"email": email, "password": password, "email_confirm": True, "user_metadata": {"username": name, "full_name": "Jengo Admin"}}
        )
        user_id = made.user.id
        client.table("profiles").insert({"id": user_id, "email": email, "username": name, "full_name": "Jengo Admin", "role": "admin"}).execute()
    except Exception:
        path.unlink()
        if user_id:
            client.auth.admin.delete_user(user_id)
        raise
    return f"Done: created @{name}. Sign-in details: {path}"


def run(client, action: str, username: str = "", yes: bool = False) -> str:
    if action == "list":
        return "\n".join(f"@{row['username']} {row.get('email') or '-'}" for row in admins(client)) or "No admins"
    if action == "create":
        return create(client, username, yes, Path.home())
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
    parser.add_argument("action", choices=["list", "create", "grant", "remove", "lock"])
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
