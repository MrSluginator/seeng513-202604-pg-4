import { Component, inject, input, signal } from '@angular/core';
import {
  form,
  FormField,
  submit,
  validateStandardSchema,
} from '@angular/forms/signals';
import {
  ResetPasswordForm,
  ResetPasswordRequest,
} from '../../../models/user.schema';
import { AuthService } from '../../services/auth-service';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TextInput } from '../../atoms/text-input/text-input';
import { Button } from '../../atoms/button/button';

@Component({
  imports: [TextInput, Button, FormField],
  selector: 'f-reset-password',
  styleUrl: './reset-password.css',
  templateUrl: './reset-password.html',
})
export class ResetPassword {
  private auth = inject(AuthService);
  private router = inject(Router);

  token = input.required<string>();

  protected model = signal({
    new_password: '',
    confirm_password: '',
  });

  protected form = form(this.model, (path) => {
    validateStandardSchema(path, ResetPasswordForm);
  });

  passwordHidden = signal(true);
  protected loading = signal(false);

  togglePassword() {
    this.passwordHidden.update((hidden) => !hidden);
  }

  protected submitForm(): void {
    submit(this.form, async () => {
      this.loading.set(true);

      const payload = ResetPasswordRequest.parse({
        new_password: this.model().new_password,
        token: this.token(),
      });

      try {
        await firstValueFrom(this.auth.resetPassword(payload));
        await this.router.navigateByUrl('/login');
      } catch (err) {
        /* */
      } finally {
        this.loading.set(false);
      }
    });
  }
}
