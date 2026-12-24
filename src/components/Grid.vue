<script setup>
defineProps(["heads", "rows"]);
</script>
<template>
  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th v-for="h in heads">{{ h }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows">
          <td v-for="x in row">{{ x }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
