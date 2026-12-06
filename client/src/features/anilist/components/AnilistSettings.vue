<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import SettingsPageHeader from '@/features/settings/SettingsPageHeader.vue'
import AnilistConnectionCard from '../components/AnilistConnectionCard.vue'
import AnilistLinkedBooks from '../components/AnilistLinkedBooks.vue'
import { useAnilistSettings } from '../composables/useAnilistSettings'

const props = withDefaults(defineProps<{ embedded?: boolean }>(), {
  embedded: false,
})
const { t } = useI18n()
const { settings, fetchSettings } = useAnilistSettings()

onMounted(fetchSettings)
</script>

<template>
  <div class="space-y-6">
    <SettingsPageHeader
      v-if="!props.embedded"
      :title="t('settings.integrations.tabs.anilist')"
      :subtitle="t('settings.integrations.providerSubtitles.anilist')"
    />

    <AnilistConnectionCard />

    <AnilistLinkedBooks v-if="settings?.connected" />
  </div>
</template>
