<script lang="ts">
  // 0.26.3: one line for an on/off setting (his ask: fewer controls, shorter texts): the name, a short hint under it
  // if needed, and a switch in the look's accent.
  let { label, hint = "", checked, onchange }: { label: string; hint?: string; checked: boolean; onchange: (on: boolean) => void } = $props();
</script>

<label class="toggle">
  <span class="tt"><span class="tl">{label}</span>{#if hint}<span class="th">{hint}</span>{/if}</span>
  <input type="checkbox" role="switch" {checked} onchange={(e) => onchange(e.currentTarget.checked)} aria-label={label} />
  <span class="knob" aria-hidden="true"></span>
</label>

<style>
  .toggle {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 4px 0;
    cursor: pointer;
  }
  .tt {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .tl {
    color: var(--text);
    font-size: 15px;
  }
  .th {
    color: var(--muted);
    font-size: 12.5px;
  }
  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .knob {
    flex: none;
    position: relative;
    width: 42px;
    height: 24px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--muted) 35%, transparent);
    transition: background 0.15s;
  }
  .knob::after {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--paper, #fff);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.25);
    transition: transform 0.15s;
  }
  input:checked + .knob {
    background: var(--accent);
  }
  input:checked + .knob::after {
    transform: translateX(18px);
  }
  input:focus-visible + .knob {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
