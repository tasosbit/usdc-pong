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
  const [assetId, setAssetId] = useState<string>('10458941')
  const [amount, setAmount] = useState<string>('')
  const [lastStatus, setLastStatus] = useState<string>('')
  const [lastTxId, setLastTxId] = useState<string>('')
  const [lastError, setLastError] = useState<string>('')
  const [explorerLink, setExplorerLink] = useState<string>('')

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
      amount: BigInt(Math.floor(1e6 * parseFloat(amount))),
    })

    const response = await appClient.send.pong({ args: { axfer }, extraFee: (1000).microAlgo() }).catch((e: Error) => {
      enqueueSnackbar(`Error calling the contract: ${e.message}`, { variant: 'error' })
      setLastError(e.message)
      setLastStatus('Error')
      setLoading(false)
      return undefined
    })

    if (!response) {
      return
    }

    setLastError('')
    setLastStatus('Completed')
    setLastTxId(response?.txIds[1] ?? '')
    const {
      groupId,
      confirmations: [{ confirmedRound }],
    } = response
    setExplorerLink(`https://lora.algokit.io/testnet/block/${confirmedRound}/group/${encodeURIComponent(groupId!)}`)

    enqueueSnackbar(`Transaction OK`, { variant: 'success' })
    setLoading(false)
  }
  console.log({ lastError })
  return (
    <dialog id="appcalls_modal" className={`modal ${openModal ? 'modal-open' : ''} bg-slate-200`}>
      <form method="dialog" className="modal-box">
        <h3 className="font-bold text-lg">USDC Pong Algorand smart contract</h3>
        <br />
        <p className="w-full text-left">Asset ID</p>
        <input
          type="text"
          placeholder="Asset ID"
          className="input input-bordered w-full mb-2"
          value={assetId}
          onChange={(e) => {
            setAssetId(e.target.value)
          }}
        />
        <p className="w-full text-left mt-2">Amount</p>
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
            {loading ? <span className="loading loading-spinner" /> : 'Round trip USDC'}
          </button>
        </div>
        {lastStatus && (
          <div className="flex flex-col gap-2 mt-4">
            <p className="text-left">Status: {lastStatus}</p>
            {lastError && <p className="overflow-scroll text-left max-w-full">Error: {lastError}</p>}
            {lastTxId && (
              <p className="overflow-hidden text-left max-w-full">
                Transaction&nbsp;ID:&nbsp;
                <a target="_blank" className="text-primary underline" href={explorerLink}>
                  {lastTxId}
                </a>
              </p>
            )}
          </div>
        )}
      </form>
    </dialog>
  )
}

export default AppCalls
