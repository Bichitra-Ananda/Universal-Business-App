import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { WebSqliteAdapter } from '@core/database/adapters/web-sqlite.adapter';
import { DATABASE_ADAPTER } from '@core/database/database-adapter.interface';
import { DatabaseService } from '@core/database/database.service';
import {
  BINARY_PERSISTENCE_STORE,
  MemoryBinaryStore,
} from '@core/database/storage/binary-persistence-store';
import { ARGON2_COST_CONFIG } from '@core/security/password-hasher.service';
import { AuthService } from '@core/authentication/auth.service';
import { SessionService } from '@core/authentication/session.service';
import { routes } from '../app.routes';
import { LoginPage } from './login/login.page';
import { RegistrationPage } from './registration/registration.page';
import { WelcomePage } from './welcome/welcome.page';

describe('Authentication & Welcome Feature Pages', () => {
  let dbService: DatabaseService;
  let authService: AuthService;
  let sessionService: SessionService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WelcomePage, RegistrationPage, LoginPage],
      providers: [
        provideRouter(routes),
        { provide: BINARY_PERSISTENCE_STORE, useValue: new MemoryBinaryStore() },
        { provide: DATABASE_ADAPTER, useClass: WebSqliteAdapter },
        {
          provide: ARGON2_COST_CONFIG,
          useValue: {
            memorySize: 1024,
            iterations: 1,
            parallelism: 1,
            hashLength: 32,
            saltLength: 16,
          },
        },
      ],
    }).compileComponents();

    dbService = TestBed.inject(DatabaseService);
    authService = TestBed.inject(AuthService);
    sessionService = TestBed.inject(SessionService);
  });

  it('WelcomePage creates a local database and updates status', async () => {
    const fixture = TestBed.createComponent(WelcomePage);
    fixture.detectChanges();
    await fixture.whenStable();

    const buttons = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    const createBtn = Array.from(buttons).find((b) => b.textContent?.includes('Create Database'));
    expect(createBtn).toBeTruthy();
    createBtn!.click();

    await vi.waitFor(
      () => {
        expect(dbService.isReady()).toBe(true);
      },
      { timeout: 5000 },
    );
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Database: ready');
  });

  it('RegistrationPage validates fields and creates an account cleanly', async () => {
    await dbService.createDatabase('ui_reg_db');
    const fixture = TestBed.createComponent(RegistrationPage);
    fixture.detectChanges();

    const comp = fixture.componentInstance as unknown as {
      form: {
        setValue: (v: { userId: string; password: string; confirmPassword: string }) => void;
      };
      onSubmit: () => Promise<void>;
    };

    comp.form.setValue({
      userId: 'ui_owner',
      password: 'UiOwnerPass#2026',
      confirmPassword: 'UiOwnerPass#2026',
    });
    await comp.onSubmit();

    const loginAttempt = await authService.login({
      userId: 'ui_owner',
      password: 'UiOwnerPass#2026',
    });
    expect(loginAttempt.success).toBe(true);
  });

  it('LoginPage authenticates valid user and handles invalid credentials', async () => {
    await dbService.createDatabase('ui_login_db');
    await authService.register({
      userId: 'login_user',
      password: 'LoginPass#2026',
      confirmPassword: 'LoginPass#2026',
    });

    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();

    const comp = fixture.componentInstance as unknown as {
      form: { setValue: (v: { userId: string; password: string }) => void };
      onSubmit: () => Promise<void>;
      loginError: () => string | null;
    };

    comp.form.setValue({ userId: 'login_user', password: 'WrongPassword!' });
    await comp.onSubmit();
    fixture.detectChanges();

    expect(sessionService.isAuthenticated()).toBe(false);
    expect(comp.loginError()).toContain('Invalid User ID or password');

    comp.form.setValue({ userId: 'login_user', password: 'LoginPass#2026' });
    await comp.onSubmit();

    expect(sessionService.isAuthenticated()).toBe(true);
    expect(sessionService.currentUserId()).toBe('login_user');
  });
});
