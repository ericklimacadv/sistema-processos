"""Offline visual workflow regression. Requires locally installed Chromium and Playwright."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect

html = Path(os.environ.get("SP_PREVIEW", Path(__file__).resolve().parents[2] / "Sistema-de-Processos-Preview.html"))
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox","--disable-background-networking","--disable-sync","--no-first-run"])
    mobile = os.environ.get("SP_MOBILE") == "1"
    context = browser.new_context(viewport={"width":390,"height":844} if mobile else {"width":1440,"height":900}, is_mobile=mobile, has_touch=mobile, offline=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(html.as_uri())
    def login(email, password):
        page.locator('input[name="email"]').fill(email)
        page.locator('input[name="password"]').fill(password)
        page.get_by_role("button",name="Entrar no sistema").click()
    def show_menu():
        if mobile and not page.locator("nav").is_visible():
            page.get_by_role("button",name="Abrir menu").click()
        expect(page.locator("nav")).to_be_visible()
    def choose(name):
        page.get_by_role("button",name=name).click()
        expect(page.get_by_role("heading",name="Visão geral")).to_be_visible()
    def nav(name):
        show_menu()
        page.locator("nav").get_by_role("button",name=name,exact=True).click()
    def logout():
        page.get_by_role("button",name="Sair",exact=True).click()
    login("teste@exemplo.com","errada")
    expect(page.get_by_role("alert")).to_be_visible()
    login("teste@exemplo.com","Teste123")
    choose("EL · Administrador Erick Lima Advocacia Acessar ambiente")
    nav("Processos")
    expect(page.get_by_text("Reclamação trabalhista demonstrativa",exact=True)).to_be_visible()
    nav("Agenda")
    page.get_by_role("button",name="Tarefa",exact=True).click()
    page.get_by_label("Descrição da tarefa").fill("Tarefa fictícia de homologação")
    page.get_by_role("button",name="Salvar tarefa",exact=True).click()
    expect(page.get_by_text("Tarefa fictícia de homologação",exact=True)).to_be_visible()
    page.get_by_role("button",name="Concluir Tarefa fictícia de homologação").click()
    expect(page.get_by_role("button",name="Reabrir Tarefa fictícia de homologação")).to_be_visible()
    nav("Administração geral")
    page.get_by_role("button",name="Criar ponto de recuperação").click()
    expect(page.get_by_text("Ponto manual",exact=True)).to_be_visible()
    page.get_by_role("button",name="Restaurar",exact=True).first.click()
    expect(page.get_by_role("button",name="Confirmar restauração")).to_be_disabled()
    page.get_by_placeholder("RESTAURAR").fill("RESTAURAR")
    page.get_by_role("button",name="Confirmar restauração").click()
    choose("EL · Administrador Erick Lima Advocacia Acessar ambiente")
    nav("Agenda")
    expect(page.get_by_text("Tarefa fictícia de homologação",exact=True)).to_be_visible()
    show_menu()
    page.get_by_role("button",name="Trocar escritório").click()
    choose("PNADV · Administrador Paulo Nascimento Advocacia Integrada Acessar ambiente")
    nav("Agenda")
    expect(page.get_by_text("Tarefa fictícia de homologação",exact=True)).to_have_count(0)
    logout()
    login("mayara@example.test","MayaraTeste123")
    choose("EL · Advogada Erick Lima Advocacia Acessar ambiente")
    expect(page.locator("nav").get_by_role("button",name="Financeiro")).to_have_count(0)
    expect(page.get_by_role("button",name="Administração geral")).to_have_count(0)
    nav("Agenda")
    expect(page.get_by_text("Tarefa fictícia de homologação",exact=True)).to_be_visible()
    logout()
    login("paulo@example.test","PauloTeste123")
    show_menu()
    expect(page.get_by_role("button",name="Trocar escritório")).to_have_count(0)
    nav("Processos")
    expect(page.get_by_text("Reclamação trabalhista demonstrativa",exact=True)).to_have_count(0)
    assert not errors, errors
    print(("MOBILE" if mobile else "DESKTOP")+" PASS: login, agenda, conclusão, backup/restauração, troca de escritório, permissões dos três usuários; nenhuma exceção JavaScript.")
    browser.close()
