"""Exercise release frontend + real local Worker/D1/R2, on a disposable database."""
import os,re
from playwright.sync_api import sync_playwright, expect
origin=os.environ['SP_SMOKE_ORIGIN']
assert re.fullmatch(r'http://(?:127\.0\.0\.1|localhost):\d+',origin)
secret=os.environ['SP_SMOKE_BOOTSTRAP']
password='Ficticia-Browser-123'
with sync_playwright() as p:
    setup=p.request.new_context(base_url=origin,extra_http_headers={'Origin':origin})
    def post(path,body,status=200):
        response=setup.post('/api/'+path,data=body)
        assert response.status==status,(path,response.status,response.text())
        return response.json()
    post('bootstrap',{'secret':secret,'name':'Administrador fictício','office':'EL fictício','email':'admin-ui@example.test','password':password},201)
    post('login',{'email':'admin-ui@example.test','password':password})
    el=setup.get('/api/me').json()['office_id']
    post('admin/office',{'name':'Paulo Nascimento PNADV fictício'})
    pn=next(x['id'] for x in setup.get('/api/admin/state').json()['offices'] if x['id']!=el)
    for name,email,offices,financial in [('Mayara fictícia','mayara-ui@example.test',[el,pn],False),('Paulo fictício','paulo-ui@example.test',[pn],True)]:
        post('admin/user',dict(name=name,email=email,password=password,offices=offices,financial_access=financial,active=True))
    setup.dispose()
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-background-networking'])
    for mobile in (False,True):
        context=browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1440,'height':900},is_mobile=mobile,has_touch=mobile)
        page=context.new_page()
        page.set_default_timeout(10000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(origin)
        def login(email):
            page.locator('input[name="email"]').fill(email)
            page.locator('input[name="password"]').fill(password)
            page.get_by_role('button',name='Entrar no sistema').click()
        def choose(name):
            page.locator('.office-card').filter(has_text=name).click()
            expect(page.get_by_role('heading',name='Visão geral')).to_be_visible()
        def menu():
            if mobile and not page.locator('nav').is_visible():page.get_by_role('button',name='Abrir menu').click()
        def nav(name):
            menu();page.locator('nav').get_by_role('button',name=name,exact=True).click()
        def logout():
            page.get_by_role('button',name='Sair',exact=True).click()
            expect(page.get_by_role('heading',name='Bem-vindo de volta')).to_be_visible()
        login('admin-ui@example.test');choose('EL fictício')
        nav('Agenda')
        task='Tarefa persistente '+('celular' if mobile else 'desktop')
        page.get_by_role('button',name='Tarefa',exact=True).click()
        page.get_by_label('Descrição da tarefa').fill(task)
        page.get_by_role('button',name='Salvar tarefa',exact=True).click()
        expect(page.get_by_text(task,exact=True)).to_be_visible()
        expect(page.get_by_role('button',name='Sair',exact=True)).to_be_enabled()
        page.reload()
        choose('EL fictício');nav('Agenda')
        expect(page.get_by_text(task,exact=True)).to_be_visible()
        page.get_by_role('button',name='Concluir '+task).click()
        expect(page.get_by_role('button',name='Reabrir '+task)).to_be_visible()
        expect(page.get_by_role('button',name='Sair',exact=True)).to_be_enabled()
        menu();page.get_by_role('button',name='Trocar escritório').click()
        choose('PNADV fictício');nav('Agenda')
        expect(page.get_by_text(task,exact=True)).to_have_count(0)
        logout()
        login('mayara-ui@example.test');choose('EL fictício');menu()
        expect(page.locator('nav').get_by_role('button',name='Financeiro')).to_have_count(0)
        expect(page.locator('nav').get_by_role('button',name='Administração geral')).to_have_count(0)
        nav('Agenda');expect(page.get_by_text(task,exact=True)).to_be_visible()
        logout()
        login('paulo-ui@example.test')
        expect(page.get_by_role('heading',name='Visão geral')).to_be_visible()
        menu();expect(page.get_by_role('button',name='Trocar escritório')).to_have_count(0)
        nav('Agenda');expect(page.get_by_text(task,exact=True)).to_have_count(0)
        assert not errors,errors
        print(('MOBILE' if mobile else 'DESKTOP')+' PASS: frontend de release, API, D1, persistência de tarefa e isolamento.')
        context.close()
    browser.close()
