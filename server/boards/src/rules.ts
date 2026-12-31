/** the airports with a board. To take one off for good, delete its code here and deploy: the app reads this list */
export const AIRPORTS = {
  Norway: 'OSL BGO TRD SVG TOS AES ALF ANX BDU BJF BNN BOO BVG EVE FDE FRO HAA HAU HFT HMR HOV HVG KKN KRS KSU LKL LKN LYR MEH MJF MOL MQN OSY RET RRS RVK SDN SKN SOG SSJ SVJ TRF VAW VDB VDS VRY',
  Finland: 'HEL IVL JOE JYV KAJ KAO KEM KOK KTT KUO MHQ OUL POR RVN TKU TMP VAA',
  Sweden: 'ARN GOT BMA MMX LLA UME OSD VBY RNB KRN',
  Taiwan: 'TPE TSA KHH RMQ TNN HUN TTT CYI PIF HCN MZG KNH LZN MFK GNI KYD CMJ WOT',
  Netherlands: 'AMS', France: 'LYS', Germany: 'HAM', Switzerland: 'GVA', Israel: 'TLV',
};
export const ALL = new Set(Object.values(AIRPORTS).join(' ').split(' '));
export const SHARED = new Set(AIRPORTS.Sweden.split(' '));
/** minutes before an airport is asked again. Sweden gives 10,001 looks in 30 days, shared with people's own flights */
export const fresh = (code: string) => (SHARED.has(code) ? 20 : code === 'TLV' ? 12 : code === 'AMS' ? 6 : 4);
/** an old board is still worth showing for a while when the airport does not answer; after that nothing is */
export const STALE = 45;
