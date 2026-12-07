<template>
  <v-sheet class="pa-2" data-test="photo-window">{{ shotYears }}</v-sheet>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { VSheet } from 'vuetify/components';

  const props = defineProps<{
    dateShotMin: string | null;
    dateShotMax: string | null;
  }>();

  const shotYears = computed(() =>
    [
      ...new Set(
        [props.dateShotMin, props.dateShotMax]
          .filter((date): date is string => !!date)
          .map((date) => date.slice(0, 4)),
      ),
    ].join(' – '),
  );
</script>
