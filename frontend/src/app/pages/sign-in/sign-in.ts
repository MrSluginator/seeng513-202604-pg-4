import { Component, computed, inject, input, signal } from '@angular/core';
import { TextInput } from '../../atoms/text-input/text-input';
import { Button } from '../../atoms/button/button';
import { TabGroup, TabOption } from '../../atoms/tab-group/tab-group';
import { Router } from '@angular/router';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth-service';
import {
  ForgotPasswordRequest,
  LoginRequest,
  SignupRequest,
  Username,
} from '../../../models/user.schema';
import { getErrorMessage } from '../../../utils/validation';
import { Logo } from '../../atoms/logo/logo';
import {
  form,
  FormField,
  submit,
  validateStandardSchema,
} from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';

type AuthMode = 'login' | 'signup';

@Component({
  imports: [
    TextInput,
    Button,
    TabGroup,
    FormsModule,
    ReactiveFormsModule,
    Logo,
    FormField,
  ],
  selector: 'f-sign-in',
  styleUrl: './sign-in.css',
  templateUrl: './sign-in.html',
})
export class SignIn {
  private readonly router = inject(Router);
  private readonly authApi = inject(AuthService);

  readonly mode = input<AuthMode>('login');

  readonly tabs: TabOption[] = [
    { value: 'login', label: 'Log In' },
    { value: 'signup', label: 'Sign Up' },
  ];

  protected switchTo(mode: AuthMode): void {
    this.router.navigate(['/', mode], { queryParamsHandling: 'preserve' });
  }

  protected readonly data = computed(() =>
    this.mode() === 'login'
      ? {
          header: 'Welcome Back!',
          text: "Log in to see what's happening around you.",
        }
      : {
          header: 'Create an account',
          text: "Start discovering new places, events what's happening",
        }
  );

  protected readonly passwordHidden = signal(true);

  togglePassword() {
    this.passwordHidden.update((prev) => !prev);
  }

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected loginModel = signal<LoginRequest>({
    email: '',
    password: '',
  });

  protected signupModel = signal<SignupRequest>({
    username: '',
    email: '',
    password: '',
  });

  protected readonly loginForm = form(this.loginModel, (path) => {
    validateStandardSchema(path, LoginRequest);
  });

  protected readonly signupForm = form(this.signupModel, (path) => {
    validateStandardSchema(path, SignupRequest);
  });

  form = computed(() =>
    this.mode() === 'login' ? this.loginForm : this.signupForm
  );

  protected submitForm(): void {
    const isLogin = this.mode() === 'login';
    const activeForm = isLogin ? this.loginForm : this.signupForm;

    submit(activeForm, async () => {
      this.loading.set(true);
      this.error.set(null);

      try {
        if (isLogin) {
          await firstValueFrom(this.authApi.login(this.loginModel()));
        } else {
          await firstValueFrom(this.authApi.signUp(this.signupModel()));
        }

        await this.router.navigateByUrl('/');
      } catch (err) {
        this.error.set(getErrorMessage(err));
      } finally {
        this.loading.set(false);
      }
    });
  }

  toGoogle() {
    return;
  }
  toApple() {
    return;
  }
  toFacebook() {
    return;
  }

  forgotPassword() {
    if (!this.loginModel().email) {
      this.error.set('Please Enter your email to reset your password');
      return;
    }
    const payload: ForgotPasswordRequest = { email: this.loginModel().email };
    this.authApi.forgotPassword(payload).subscribe({
      error: (err) => console.log(err),
    });
  }
}
