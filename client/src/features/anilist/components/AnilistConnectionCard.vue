<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { onMounted, reactive, ref, watch } from 'vue'
import { Link, Save, CheckCircle2, AlertCircle, Info, Loader2, Unlink, ExternalLink } from '@lucide/vue'
import { toast } from 'vue-sonner'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'
import { SECRET_INPUT_ATTRS } from '@/lib/secret-input'
import { useAnilistSettings } from '../composables/useAnilistSettings'

const { settings, authUrl, saving, validating, error, fetchSettings, fetchAuthUrl, saveSettings, disconnect, validateToken } = useAnilistSettings()

const tokenInput = ref('')
const tokenVisible = ref(false)
const validationResult = ref<{ valid: boolean; username?: string } | null>(null)

const form = reactive({
  enabled: true,
  autoSyncOnStatusChange: true,
  autoSyncOnProgressUpdate: true,
  autoSyncOnRatingChange: true,
})

onMounted(async () => {
  await Promise.all([fetchSettings(), fetchAuthUrl()])
  if (settings.value) {
    form.enabled = settings.value.enabled
    form.autoSyncOnStatusChange = settings.value.autoSyncOnStatusChange
    form.autoSyncOnProgressUpdate = settings.value.autoSyncOnProgressUpdate
    form.autoSyncOnRatingChange = settings.value.autoSyncOnRatingChange
  }
})

watch(tokenInput, () => {
  validationResult.value = null
})

async function handleValidateToken() {
  if (!tokenInput.value.trim()) {
    toast.error('Paste an AniList access token first')
    return
  }
  validationResult.value = await validateToken(tokenInput.value.trim())
  if (!validationResult.value.valid) toast.error('AniList rejected that token')
}

async function handleSave() {
  const token = tokenInput.value.trim()
  const ok = await saveSettings({
    ...(token ? { accessToken: token } : {}),
    enabled: form.enabled,
    autoSyncOnStatusChange: form.autoSyncOnStatusChange,
    autoSyncOnProgressUpdate: form.autoSyncOnProgressUpdate,
    autoSyncOnRatingChange: form.autoSyncOnRatingChange,
  })
  if (ok) {
    tokenInput.value = ''
    validationResult.value = null
    toast.success(token ? 'AniList connected' : 'AniList settings saved')
  } else {
    toast.error(error.value ?? 'Failed to save settings')
  }
}

async function handleDisconnect() {
  await disconnect()
  tokenInput.value = ''
  validationResult.value = null
  toast.success('AniList disconnected')
}

function toggleTokenVisible() {
  tokenVisible.value = !tokenVisible.value
}
</script>

<template>
  <div class="border border-border rounded-lg bg-card px-4 py-4 md:px-5 md:py-5 shadow-xs space-y-5">
    <div class="flex items-center gap-3">
      <Link class="size-5 text-primary shrink-0" />
      <div>
        <p class="font-medium text-sm">Connection</p>
        <p class="text-xs text-muted-foreground mt-0.5">Connect your AniList account to sync manga progress.</p>
      </div>
      <div v-if="settings?.connected" class="ml-auto flex items-center gap-1.5 text-xs text-green-600">
        <CheckCircle2 class="size-3.5" />
        Connected
      </div>
    </div>

    <div class="flex items-start gap-2 rounded-md border border-border/70 bg-muted/40 px-2.5 py-2">
      <Info class="size-3.5 shrink-0 text-muted-foreground mt-0.5" />
      <p class="text-xs text-muted-foreground leading-relaxed">
        AniList uses OAuth. Open the authorization page, approve BookOrbit, then copy the token AniList shows and paste it below. The token stays on
        your server and is only used for your account.
      </p>
    </div>

    <div v-if="settings?.connected" class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span
        >Connected as <span class="font-medium text-foreground">{{ settings.username }}</span></span
      >
      <span v-if="settings.scoreFormat">· score format {{ settings.scoreFormat }}</span>
    </div>

    <div class="space-y-2">
      <div class="flex items-center justify-between gap-3">
        <label class="text-xs font-medium text-muted-foreground uppercase tracking-wider">
          {{ settings?.connected ? 'Replace access token' : 'AniList access token' }}
        </label>
        <a
          v-if="authUrl"
          :href="authUrl"
          target="_blank"
          rel="noopener"
          class="inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2"
        >
          Open AniList
          <ExternalLink class="size-3" />
        </a>
        <a
          v-else
          href="https://anilist.co/settings/developer"
          target="_blank"
          rel="noopener"
          class="text-xs text-primary underline underline-offset-2"
        >
          Create an AniList client
        </a>
      </div>
      <div class="flex gap-2">
        <input
          v-model="tokenInput"
          v-bind="SECRET_INPUT_ATTRS"
          type="text"
          placeholder="Paste the AniList access token"
          class="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
          :class="{ 'input-secret': !tokenVisible }"
        />
        <Button variant="outline" size="sm" type="button" @click="toggleTokenVisible">
          {{ tokenVisible ? 'Hide' : 'Show' }}
        </Button>
      </div>
      <p v-if="!authUrl" class="text-[11px] text-muted-foreground leading-relaxed">
        Set <code class="px-1 rounded-xs bg-muted">ANILIST_CLIENT_ID</code> on the server to show the one-click authorization link. Use redirect URL
        <code class="px-1 rounded-xs bg-muted">https://anilist.co/api/v2/oauth/pin</code> when creating the client.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" type="button" :disabled="validating || !tokenInput.trim()" @click="handleValidateToken">
        <Loader2 v-if="validating" class="size-3 animate-spin" />
        Validate token
      </Button>
      <span
        v-if="validationResult !== null"
        class="flex items-center gap-1 text-xs"
        :class="validationResult.valid ? 'text-green-600' : 'text-destructive'"
      >
        <CheckCircle2 v-if="validationResult.valid" class="size-3.5" />
        <AlertCircle v-else class="size-3.5" />
        {{ validationResult.valid ? `Valid${validationResult.username ? `: ${validationResult.username}` : ''}` : 'Invalid token' }}
      </span>
    </div>

    <div class="space-y-3 pt-2 border-t border-border">
      <p class="text-xs font-medium text-muted-foreground uppercase tracking-wider">Sync options</p>
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-4">
          <div>
            <p class="text-sm">Enable AniList sync</p>
            <p class="text-xs text-muted-foreground mt-0.5">Turn all automatic AniList updates on or off.</p>
          </div>
          <ToggleSwitch v-model="form.enabled" aria-label="Enable AniList sync" />
        </div>
        <div class="flex items-center justify-between gap-4">
          <div>
            <p class="text-sm">Sync on status change</p>
            <p class="text-xs text-muted-foreground mt-0.5">Update AniList when a book moves between reading, completed, paused or dropped.</p>
          </div>
          <ToggleSwitch v-model="form.autoSyncOnStatusChange" :disabled="!form.enabled" aria-label="Sync AniList on status change" />
        </div>
        <div class="flex items-center justify-between gap-4">
          <div>
            <p class="text-sm">Sync on progress change</p>
            <p class="text-xs text-muted-foreground mt-0.5">Update chapter or volume progress as you read.</p>
          </div>
          <ToggleSwitch v-model="form.autoSyncOnProgressUpdate" :disabled="!form.enabled" aria-label="Sync AniList on progress change" />
        </div>
        <div class="flex items-center justify-between gap-4">
          <div>
            <p class="text-sm">Sync on rating change</p>
            <p class="text-xs text-muted-foreground mt-0.5">Update the AniList score when you rate a linked book.</p>
          </div>
          <ToggleSwitch v-model="form.autoSyncOnRatingChange" :disabled="!form.enabled" aria-label="Sync AniList on rating change" />
        </div>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
      <Button size="sm" type="button" :disabled="saving || (!settings?.connected && !tokenInput.trim())" @click="handleSave">
        <Loader2 v-if="saving" class="size-3 animate-spin" />
        <Save v-else class="size-3" />
        {{ settings?.connected ? 'Save' : 'Connect' }}
      </Button>
      <Button v-if="settings?.connected" variant="outline" size="sm" type="button" :disabled="saving" @click="handleDisconnect">
        <Unlink class="size-3" />
        Disconnect
      </Button>
    </div>
  </div>
</template>
