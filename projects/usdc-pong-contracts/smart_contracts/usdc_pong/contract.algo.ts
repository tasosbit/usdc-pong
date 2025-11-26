import { assert, Asset, Contract, Global, gtxn, itxn } from "@algorandfoundation/algorand-typescript";

export class UsdcPong extends Contract {
  optin(asset: Asset) {
    itxn
      .assetTransfer({
        xferAsset: asset,
        assetReceiver: Global.currentApplicationAddress,
        assetAmount: 0,
        fee: 0,
      })
      .submit();
  }

  pong(axfer: gtxn.AssetTransferTxn) {
    assert(axfer.assetReceiver === Global.currentApplicationAddress);
    itxn
      .assetTransfer({
        xferAsset: axfer.xferAsset,
        assetReceiver: axfer.sender,
        assetAmount: axfer.assetAmount,
        fee: 0,
      })
      .submit();
  }
}
