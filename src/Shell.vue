<script setup lang="ts">
import { ref } from 'vue'
import { desk, useDesk } from './desk/store'
import { deskMeta, deskModules, deskRoutes, personas } from './desk/config'
import type { ActionOutcome } from './desk/types'

const app = useDesk()
const error = ref('')
const resetArmed = ref(false)
let resetTimer: ReturnType<typeof setTimeout> | undefined

function updateActor(event: Event) {
  const outcome: ActionOutcome = desk.setActor((event.target as HTMLSelectElement).value)
  error.value = outcome.ok ? '' : outcome.error ?? '身份切换失败。'
}

function onReset() {
  if (!resetArmed.value) {
    resetArmed.value = true
    resetTimer = setTimeout(() => { resetArmed.value = false }, 4000)
    return
  }
  clearTimeout(resetTimer)
  resetArmed.value = false
  const outcome = desk.resetDemo()
  error.value = outcome.ok ? '' : outcome.error ?? '重置失败。'
}
</script>

<template>
  <div class="shell">
    <header class="masthead">
      <RouterLink class="brand" to="/"><span class="brand-mark" aria-hidden="true">{{ deskMeta.brand.slice(0, 1) }}</span>{{ deskMeta.brand }}<span class="brand-sub">图录换版校核台</span></RouterLink>
      <nav aria-label="业务模块">
        <RouterLink v-for="(path, index) in deskRoutes" :key="path" :to="path" :data-testid="`nav-${path === '/' ? 'deadline' : path.slice(1)}`">{{ deskModules[index] }}</RouterLink>
      </nav>
      <div class="shell-tools">
        <label class="switch-role">演示身份
          <select :value="app.state.actorId" data-testid="actor-select" @change="updateActor">
            <option v-for="persona in personas" :key="persona.id" :value="persona.id">{{ persona.label }}</option>
          </select>
        </label>
        <AppButton class="reset-btn" :class="{ primary: resetArmed }" @click="onReset">{{ resetArmed ? '再点确认重置' : '重置演示' }}</AppButton>
      </div>
    </header>
    <p v-if="error" class="feedback shell-error" role="alert">{{ error }}</p>
    <RouterView />
  </div>
</template>

<style scoped>
.brand-sub { font-size: 12px; font-weight: 400; color: var(--muted); border-left: 1px solid var(--line); padding-left: 10px; margin-left: 2px; white-space: nowrap; }
.shell-tools { display: flex; align-items: center; gap: 10px; }
.shell-error { max-width: 1320px; margin: 10px auto 0; padding-inline: 29px; }
@media (max-width: 720px) {
  .brand-sub { display: none; }
  .shell-tools { grid-column: 2; grid-row: 1; }
  .shell-tools .reset-btn { display: none; }
}
</style>
