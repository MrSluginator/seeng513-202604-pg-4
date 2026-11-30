import { Review } from '../../../models/review.schema';
import { Component, computed, input, signal } from '@angular/core';
import { Button } from '../../atoms/button/button';
import { IconProgressBar } from '../icon-progress-bar/icon-progress-bar';
import { ProfileButton } from '../profile-button/profile-button';

@Component({
  imports: [Button, IconProgressBar, ProfileButton],
  selector: 'f-comment',
  styleUrl: './comment.css',
  templateUrl: './comment.html',
})
export class Comment {
  readonly review = input.required<Review>();
  readonly ratingLabel = computed(() => `${this.review()?.rating ?? 0} / 5`);

  sparked = signal(false);
  sparkLabel = computed(() => `Send a spark to ${this.review()?.user_id}`);

  protected onSpark(): void {
    this.sparked.update((prev) => !prev);
  }
}
