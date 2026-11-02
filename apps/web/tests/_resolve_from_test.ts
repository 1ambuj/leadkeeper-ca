console.log('resolve', import.meta.resolve('@shared/domain'));
const mod = await import('@shared/domain');
console.log('ok', typeof mod.canCompleteFollowUp, Object.keys(mod).length);
