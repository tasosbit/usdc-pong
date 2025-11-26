import { AlgorandClient } from '@algorandfoundation/algokit-utils'
import { OnSchemaBreak, OnUpdate } from '@algorandfoundation/algokit-utils/types/app'
import { useWallet } from '@txnlab/use-wallet-react'
import { useSnackbar } from 'notistack'
import { useState } from 'react'
import { UsdcPongFactory } from '../contracts/UsdcPong'
import { getAlgodConfigFromViteEnvironment, getIndexerConfigFromViteEnvironment } from '../utils/network/getAlgoClientConfigs'

interface AppCallsInterface {
  openModal: boolean
  setModalState: (value: boolean) => void
}

const AppCalls = ({ openModal, setModalState }: AppCallsInterface) => {
  const [loading, setLoading] = useState<boolean>(false)
  const { enqueueSnackbar } = useSnackbar()
  const { transactionSigner, activeAddress } = useWallet()
  const [assetId, setAssetId] = useState<string>('')
  const [amount, setAmount] = useState<string>('')

  const ready = !!transactionSigner && !!activeAddress && !!assetId && !!amount

  const algodConfig = getAlgodConfigFromViteEnvironment()
  const indexerConfig = getIndexerConfigFromViteEnvironment()
  const algorand = AlgorandClient.fromConfig({
    algodConfig,
    indexerConfig,
  })
  algorand.setDefaultSigner(transactionSigner)

  const sendAppCall = async () => {
    setLoading(true)

    // Please note, in typical production scenarios,
    // you wouldn't want to use deploy directly from your frontend.
    // Instead, you would deploy your contract on your backend and reference it by id.
    // Given the simplicity of the starter contract, we are deploying it on the frontend
    // for demonstration purposes.
    const factory = new UsdcPongFactory({
      defaultSender: activeAddress ?? undefined,
      algorand,
    })
    const deployResult = await factory
      .deploy({
        onSchemaBreak: OnSchemaBreak.AppendApp,
        onUpdate: OnUpdate.AppendApp,
      })
      .catch((e: Error) => {
        enqueueSnackbar(`Error deploying the contract: ${e.message}`, { variant: 'error' })
        setLoading(false)
        return undefined
      })

    if (!deployResult) {
      return
    }

    const { appClient } = deployResult

    const assetIdBigint = BigInt(assetId)
    const { assets } = await algorand.account.getInformation(appClient.appAddress)
    const isOptedIn = assets?.some(({ assetId: aId }) => aId === assetIdBigint)

    if (!isOptedIn) await appClient.send.optin({ args: { asset: assetIdBigint }, extraFee: (1000).microAlgo() })

    const axfer = await algorand.createTransaction.assetTransfer({
      sender: activeAddress!,
      assetId: assetIdBigint,
      receiver: appClient.appAddress,
      amount: BigInt(amount),
      extraFee: (1000).microAlgo(),
    })

    const response = await appClient.send.pong({ args: { axfer } }).catch((e: Error) => {
      enqueueSnackbar(`Error calling the contract: ${e.message}`, { variant: 'error' })
      setLoading(false)
      return undefined
    })

    if (!response) {
      return
    }

    enqueueSnackbar(`Response from the contract: ${response.return}`, { variant: 'success' })
    setLoading(false)
  }

  return (
    <dialog id="appcalls_modal" className={`modal ${openModal ? 'modal-open' : ''} bg-slate-200`}>
      <form method="dialog" className="modal-box">
        <h3 className="font-bold text-lg">Say hello to your Algorand smart contract</h3>
        <br />
        <input
          type="text"
          placeholder="Asset ID"
          className="input input-bordered w-full mb-2"
          value={assetId}
          onChange={(e) => {
            setAssetId(e.target.value)
          }}
        />
        <input
          type="text"
          placeholder="Amount"
          className="input input-bordered w-full"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value)
          }}
        />
        <div className="modal-action ">
          <button className="btn" onClick={() => setModalState(!openModal)}>
            Close
          </button>
          <button className={`btn`} onClick={sendAppCall} disabled={!ready}>
            {loading ? <span className="loading loading-spinner" /> : 'Round trip 1 USDC'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

export default AppCalls
