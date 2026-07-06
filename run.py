from app import create_app, init_database

app = create_app()


def main():
    creds = init_database(app)
    if creds:
        username, password = creds
        line = "=" * 56
        print(f"\n{line}")
        print("  СОЗДАНА УЧЁТНАЯ ЗАПИСЬ АДМИНИСТРАТОРА")
        print(f"  Логин:  {username}")
        print(f"  Пароль: {password}")
        print("  (также сохранено в data/ADMIN_CREDENTIALS.txt)")
        print(f"{line}\n")

    host = app.config["HOST"]
    port = app.config["PORT"]
    print(f"Откройте: http://{host}:{port}")
    # debug=False всегда: отладчик Flask = выполнение кода через браузер.
    app.run(host=host, port=port, debug=False)


if __name__ == "__main__":
    main()
