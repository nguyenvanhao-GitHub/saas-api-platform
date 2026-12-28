import { TestBed } from '@angular/core/testing';
import { HintComponent } from './hint.component';

describe('HintComponent', () => {
  function create() {
    const fixture = TestBed.createComponent(HintComponent);
    fixture.componentRef.setInput('text', 'The whole story');
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector('button')!;
    const press = () => {
      button.click();
      fixture.detectChanges();
    };
    const shown = () => {
      fixture.detectChanges();
      return host.querySelector<HTMLElement>('[data-testid="hint"]');
    };
    return { host, button, press, shown };
  }

  afterEach(() => document.body.replaceChildren());

  it('shows its text only after a press, and hides it with the next one', () => {
    const { button, press, shown } = create();
    expect(shown()).toBeNull();
    press();
    expect(shown()?.textContent).toBe('The whole story');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    press();
    expect(shown()).toBeNull();
  });

  it('closes on a click elsewhere, and on Escape with the focus on its button', () => {
    const { button, press, shown } = create();
    press();
    document.body.click();
    expect(shown()).toBeNull();
    press();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(shown()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('stays inside the window when the button is near its right edge', () => {
    const { host, press, shown } = create();
    jest.spyOn(host, 'getBoundingClientRect').mockReturnValue({ left: 1000 } as DOMRect);
    press();
    // 1024 wide, 288 for the text and 16 beside it.
    expect(shown()?.style.left).toBe('-280px');
  });
});
