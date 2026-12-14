import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideDatabaseLayer } from '@core/database/database.providers';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideDatabaseLayer()],
    }).compileComponents();
  });

  it('should create the app and mount the responsive shell', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance).toBeTruthy();
    expect(compiled.querySelector('uba-app-shell')).toBeTruthy();
    expect(compiled.querySelector('uba-sidebar')).toBeTruthy();
    expect(compiled.querySelector('uba-header')).toBeTruthy();
    expect(compiled.textContent).toContain('Universal Business App');
  });
});
